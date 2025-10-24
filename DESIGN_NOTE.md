# Audit Logging System - Design Documentation

## Executive Summary

This document outlines the design and architecture for an automated audit logging system integrated into Strapi's Content API. The system captures and stores comprehensive metadata for all create, update, and delete operations, providing a complete audit trail with filtering, pagination, and role-based access control.

## Architecture Overview

### High-Level Design

The audit logging system is implemented as a Strapi plugin that integrates with the core framework using lifecycle hooks and the plugin architecture pattern.

```
┌─────────────────────────────────────────────────────────────┐
│                      User Request (API)                      │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              Strapi Content API Layer                        │
│  (Controllers → Services → Database Operations)              │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              Database Lifecycle Events                       │
│  (beforeCreate, afterCreate, beforeUpdate, etc.)             │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│            Audit Log Subscriber (Event Handler)              │
│  • Captures event details                                    │
│  • Extracts user context (IP, user agent, user ID)           │
│  • Calculates diffs for updates                              │
│  • Checks configuration (enabled, excludeContentTypes)       │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              Audit Log Service                               │
│  • Validates and processes log data                          │
│  • Stores audit entries asynchronously                       │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              audit_logs Collection (Database)                │
│  • Indexed by contentType, action, timestamp, user           │
│  • Stores complete audit trail                              │
└─────────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              REST API Endpoint (/audit-logs)                 │
│  • Filtering (content type, user, action, date range)        │
│  • Pagination and sorting                                    │
│  • Role-based access control (read_audit_logs permission)    │
└─────────────────────────────────────────────────────────────┘
```

## Component Design

### 1. Plugin Structure

The audit logging system follows the standard Strapi plugin architecture:

```
src/plugins/audit-log/
├── server/
│   ├── index.ts                    # Main plugin export
│   ├── bootstrap.ts                # Plugin initialization & lifecycle hook setup
│   ├── register.ts                 # Permission registration
│   ├── config/
│   │   └── index.ts                # Configuration schema & validation
│   ├── content-types/
│   │   └── audit-log/
│   │       └── schema.json         # audit_logs collection schema
│   ├── services/
│   │   └── audit-log.ts            # Core business logic
│   ├── controllers/
│   │   └── audit-log.ts            # HTTP request handlers
│   ├── routes/
│   │   └── index.ts                # API endpoint definitions
│   └── subscribers/
│       └── audit-subscriber.ts     # Lifecycle event handler
└── package.json
```

### 2. Data Model (audit_logs Schema)

**Collection Name**: `audit_logs`

**Attributes**:

| Field | Type | Description | Indexed |
|-------|------|-------------|---------|
| `contentType` | string | UID of the modified content type (e.g., 'api::article.article') | Yes |
| `documentId` | string | Unique identifier of the modified record | Yes |
| `action` | enumeration | Type of operation: 'create', 'update', or 'delete' | Yes |
| `user` | relation | Reference to admin::user (authenticated user who performed action) | Yes |
| `payload` | json | Full data for create/delete; changed fields for update | No |
| `previousData` | json | Previous state of record (for updates and deletes) | No |
| `timestamp` | datetime | When the operation occurred (auto-populated) | Yes |
| `ipAddress` | string | Client IP address from request | No |
| `userAgent` | string | Browser/client user agent string | No |

**Indexing Strategy**:
- Composite index on `(contentType, action, timestamp)` for efficient filtering
- Index on `user` for user-specific queries
- Index on `timestamp` for date range queries

### 3. Lifecycle Hook Integration

**Implementation Location**: `server/bootstrap.ts`

**Hook Strategy**:
- Subscribe to database lifecycle events during plugin bootstrap
- Use `after*` events (afterCreate, afterUpdate, afterDelete) to ensure operations succeeded
- Handle events asynchronously to avoid blocking primary operations

**Event Flow**:

```typescript
strapi.db.lifecycles.subscribe(({ strapi }) => {
  return async (event) => {
    const { action, model, params, result, state } = event;

    // Extract request context (user, IP, user agent)
    const ctx = state.ctx;

    // Check if logging is enabled and content type is not excluded
    if (!shouldLog(model.uid)) return;

    // Build audit log entry
    const logEntry = {
      contentType: model.uid,
      documentId: result?.documentId,
      action: mapActionType(action),
      user: ctx?.state?.user?.id,
      payload: calculatePayload(action, params, result),
      previousData: getPreviousData(action, params),
      ipAddress: ctx?.request?.ip,
      userAgent: ctx?.request?.headers['user-agent'],
    };

    // Store asynchronously (don't block main operation)
    await strapi.plugin('audit-log').service('auditLog').createLog(logEntry);
  };
});
```

**Supported Actions**:
- `afterCreate` → audit action: 'create'
- `afterUpdate` → audit action: 'update'
- `afterDelete` → audit action: 'delete'
- `afterDeleteMany` → audit action: 'delete' (bulk operations)

### 4. Service Layer

**Location**: `server/services/audit-log.ts`

**Key Methods**:

```typescript
interface AuditLogService {
  // Core logging
  createLog(entry: AuditLogEntry): Promise<AuditLog>;

  // Querying with filters
  findLogs(params: {
    filters?: {
      contentType?: string;
      userId?: number;
      action?: 'create' | 'update' | 'delete';
      dateRange?: { start: Date; end: Date };
    };
    pagination?: { page: number; pageSize: number };
    sort?: string | string[];
  }): Promise<{ results: AuditLog[]; pagination: PaginationInfo }>;

  // Single entry retrieval
  findOne(id: number): Promise<AuditLog>;

  // Configuration checks
  isEnabled(contentType?: string): boolean;

  // Utility methods
  calculateDiff(oldData: any, newData: any): object;
  getUserContext(ctx: Context): UserContext;
}
```

**Service Responsibilities**:
- Validate and sanitize audit log data
- Apply configuration rules (enabled flag, excluded content types)
- Perform database operations for storing and retrieving logs
- Calculate diffs for update operations
- Extract user context from request

### 5. REST API Controller

**Location**: `server/controllers/audit-log.ts`

**Endpoints**:

| Method | Path | Handler | Description |
|--------|------|---------|-------------|
| GET | `/audit-logs` | `find` | Retrieve audit logs with filtering, pagination, and sorting |
| GET | `/audit-logs/:id` | `findOne` | Get a single audit log entry by ID |

**Query Parameters** (for `/audit-logs`):

```typescript
{
  // Filtering
  filters?: {
    contentType?: string;           // e.g., 'api::article.article'
    userId?: number;                // ID of user who performed action
    action?: 'create' | 'update' | 'delete';
    startDate?: string;             // ISO 8601 date string
    endDate?: string;               // ISO 8601 date string
  };

  // Pagination
  pagination?: {
    page?: number;                  // Default: 1
    pageSize?: number;              // Default: 25, max: 100
  };

  // Sorting
  sort?: string | string[];         // e.g., 'timestamp:desc' or ['timestamp:desc', 'action:asc']
}
```

**Response Format**:

```typescript
{
  data: [
    {
      id: 1,
      contentType: 'api::article.article',
      documentId: 'abc123',
      action: 'update',
      user: {
        id: 1,
        firstname: 'John',
        lastname: 'Doe',
        email: 'john@example.com'
      },
      payload: { title: 'Updated Title' },
      previousData: { title: 'Original Title' },
      timestamp: '2025-10-24T12:00:00Z',
      ipAddress: '192.168.1.1',
      userAgent: 'Mozilla/5.0...'
    }
  ],
  meta: {
    pagination: {
      page: 1,
      pageSize: 25,
      pageCount: 10,
      total: 250
    }
  }
}
```

### 6. Access Control & Permissions

**Permission Definition**:
- UID: `plugin::audit-log.read`
- Display Name: "Read Audit Logs"
- Section: "Plugins"

**Registration** (in `server/register.ts`):

```typescript
strapi.admin.services.permission.actionProvider.registerMany([
  {
    section: 'plugins',
    displayName: 'Read',
    uid: 'read',
    pluginName: 'audit-log',
  },
]);
```

**Route Protection**:

```typescript
{
  method: 'GET',
  path: '/audit-logs',
  handler: 'auditLog.find',
  config: {
    policies: [
      {
        name: 'admin::hasPermissions',
        config: { actions: ['plugin::audit-log.read'] }
      }
    ]
  }
}
```

**Permission Assignment**:
- Administrators can assign `read_audit_logs` permission to specific roles
- Accessible via: Settings → Administration Panel → Roles → [Role Name] → Plugins → Audit Log
- Only users with this permission can access the `/audit-logs` endpoint

### 7. Configuration System

**Configuration File** (`config/plugins.ts`):

```typescript
export default {
  'audit-log': {
    enabled: true,
    config: {
      enabled: true,                    // Global enable/disable
      excludeContentTypes: [            // Content types to skip logging
        'plugin::upload.file',
        'plugin::users-permissions.permission',
        'admin::permission',
        'admin::role'
      ],
    },
  },
};
```

**Configuration Schema** (`server/config/index.ts`):

```typescript
export default {
  default: {
    enabled: true,
    excludeContentTypes: [],
  },
  validator(config) {
    if (typeof config.enabled !== 'boolean') {
      throw new Error('enabled must be a boolean');
    }
    if (!Array.isArray(config.excludeContentTypes)) {
      throw new Error('excludeContentTypes must be an array');
    }
    if (config.excludeContentTypes.some(ct => typeof ct !== 'string')) {
      throw new Error('All excludeContentTypes entries must be strings');
    }
  },
};
```

**Configuration Usage**:

```typescript
const config = strapi.plugin('audit-log').config;

function shouldLog(contentType: string): boolean {
  if (!config.enabled) return false;
  if (config.excludeContentTypes.includes(contentType)) return false;
  return true;
}
```

## Implementation Details

### Diff Calculation for Updates

For update operations, we calculate and store only the changed fields to reduce storage:

```typescript
function calculateDiff(oldData: any, newData: any): object {
  const diff = {};

  for (const key in newData) {
    if (oldData[key] !== newData[key]) {
      diff[key] = {
        from: oldData[key],
        to: newData[key]
      };
    }
  }

  return diff;
}
```

### User Context Extraction

Extract authenticated user and request metadata:

```typescript
function getUserContext(ctx: any) {
  return {
    userId: ctx?.state?.user?.id || null,
    ipAddress: ctx?.request?.ip || null,
    userAgent: ctx?.request?.headers?['user-agent'] || null,
  };
}
```

### Asynchronous Logging

Audit logging is performed asynchronously to avoid blocking primary operations:

```typescript
async function logAction(entry: AuditLogEntry) {
  try {
    await strapi.plugin('audit-log').service('auditLog').createLog(entry);
  } catch (error) {
    // Log error but don't throw (don't block main operation)
    strapi.log.error('[Audit Log] Failed to create log entry:', error);
  }
}
```

### Error Handling Strategy

1. **Non-blocking**: Logging failures never interrupt primary operations
2. **Graceful degradation**: Log errors to Strapi's error logger
3. **Validation**: Validate input before storage
4. **Transaction safety**: Audit logs are committed after main operation succeeds

## Performance Considerations

### Database Indexing

Indexes are critical for query performance:

```json
{
  "indexes": [
    {
      "name": "audit_logs_content_type_action_timestamp",
      "columns": ["contentType", "action", "timestamp"]
    },
    {
      "name": "audit_logs_user",
      "columns": ["user"]
    },
    {
      "name": "audit_logs_timestamp",
      "columns": ["timestamp"]
    }
  ]
}
```

### Pagination Limits

- Default page size: 25
- Maximum page size: 100
- Prevents excessive memory usage and query timeouts

### Async Processing

All logging operations are asynchronous to minimize latency impact on API responses.

### Data Retention (Future Enhancement)

Potential optimizations:
- Archive old logs to separate table
- Implement TTL (time-to-live) for automatic cleanup
- Compress payload data for storage efficiency

## Security Considerations

### Permission-Based Access

- Only users with `plugin::audit-log.read` permission can access logs
- No public access to audit trail

### Data Sanitization

- Sensitive fields (passwords, tokens) should be filtered from payloads
- User agent and IP address collection complies with privacy requirements

### Audit Trail Integrity

- Audit logs are append-only (no update or delete operations)
- Immutable record of all changes

### IP and User Agent Tracking

- Captures forensic data for security investigations
- Helps identify suspicious activity patterns

## Testing Strategy

### Unit Tests

- Service methods (createLog, findLogs, calculateDiff)
- Configuration validation
- Permission checks

### Integration Tests

- Lifecycle hook triggers on CRUD operations
- API endpoint responses with various filters
- Permission enforcement

### E2E Tests

- Complete flow: create content → verify audit log entry
- Multi-filter queries with pagination
- Access control verification

## Scalability

### High-Volume Scenarios

For systems with millions of audit entries:

1. **Partitioning**: Partition `audit_logs` table by date
2. **Read Replicas**: Query logs from read replicas
3. **Archival**: Move old logs to cold storage
4. **Sampling**: Optional sampling mode for very high-traffic systems

### Horizontal Scaling

The design supports horizontal scaling:
- Stateless service layer
- Database-agnostic implementation
- No in-memory caching dependencies

## Trade-offs and Design Decisions

### 1. After vs Before Hooks

**Decision**: Use `after*` lifecycle hooks (afterCreate, afterUpdate, afterDelete)

**Rationale**:
- Ensures operation succeeded before logging
- Avoids logging failed operations
- Provides access to final result data

**Trade-off**: Slight delay in logging (but asynchronous, so no user impact)

### 2. Full Payload vs Diff Only

**Decision**: Store full payload for create/delete; diff for updates

**Rationale**:
- Create: Full payload needed for complete record
- Update: Diff reduces storage and highlights changes
- Delete: Full payload preserves deleted data

**Trade-off**: More complex logic but better storage efficiency

### 3. Sync vs Async Logging

**Decision**: Asynchronous logging

**Rationale**:
- No impact on API response times
- Better user experience
- Acceptable for audit use case (near-real-time is sufficient)

**Trade-off**: Potential for log loss if system crashes (acceptable risk)

### 4. Plugin vs Core Feature

**Decision**: Implement as a plugin

**Rationale**:
- Modular and maintainable
- Can be enabled/disabled per project
- Follows Strapi best practices
- Easier to test and version independently

**Trade-off**: Slightly more complex integration

### 5. Permission Granularity

**Decision**: Single `read` permission (not separate create/update/delete permissions)

**Rationale**:
- Audit logs are read-only by design
- Simplifies permission model
- Sufficient for most use cases

**Trade-off**: Cannot restrict access to specific action types

## Future Enhancements

1. **Real-time Notifications**: Webhook or WebSocket notifications for critical changes
2. **Advanced Analytics**: Dashboard with change statistics and trends
3. **Export Functionality**: Export audit logs to CSV, JSON, or PDF
4. **Retention Policies**: Automatic archival and cleanup
5. **Field-Level Permissions**: Log access to sensitive fields
6. **Comparison View**: Side-by-side comparison of old vs new values in UI
7. **Rollback Capability**: Revert changes based on audit trail
8. **Integration with SIEM**: Export to security information and event management systems

## Conclusion

This audit logging system provides comprehensive tracking of all content changes in Strapi with minimal performance impact. The design prioritizes:

- **Reliability**: Non-blocking async operations
- **Security**: Permission-based access and immutable logs
- **Performance**: Database indexing and pagination
- **Flexibility**: Configurable exclusions and filters
- **Maintainability**: Standard plugin architecture

The implementation follows Strapi best practices and integrates seamlessly with the existing framework.
