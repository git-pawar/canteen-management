# API Specification — Canteen Management System

Base URL: `https://your-api.com/api/v1`
All requests/responses in JSON. Auth via `Authorization: Bearer <token>`.

## Auth Endpoints
| Method | Path               | Auth        | Description               |
|--------|--------------------|-------------|---------------------------|
| POST   | /auth/login        | None        | Login + MFA               |
| POST   | /auth/refresh      | None        | Refresh access token      |
| POST   | /auth/logout       | Any         | Revoke session            |

### POST /auth/login
Request:
```json
{ "email": "admin@co.com", "password": "secret123", "mfaToken": "123456" }
```
Response 200:
```json
{ "success": true, "accessToken": "...", "refreshToken": "...", "user": { "id": "...", "role": "admin" } }
```
Response 202 (MFA required):
```json
{ "success": true, "requiresMfa": true, "message": "MFA token required" }
```

## User Endpoints
| Method | Path           | Auth  | Description           |
|--------|----------------|-------|-----------------------|
| GET    | /users         | Admin | List users (paginated)|
| POST   | /users         | Admin | Create user           |
| GET    | /users/me      | Any   | Current user profile  |
| PATCH  | /users/:id     | Admin | Update user           |
| DELETE | /users/:id     | Admin | Soft delete user      |

## RFID Endpoints
| Method | Path                     | Auth  | Description              |
|--------|--------------------------|-------|--------------------------|
| POST   | /rfid/scan               | None  | Process card scan        |
| POST   | /rfid/issue              | Admin | Issue new card           |
| PATCH  | /rfid/:id/status         | Admin | Block/deactivate card    |
| GET    | /rfid/employee/:empId    | Admin | Get employee's cards     |

### POST /rfid/scan
Request: `{ "rawUid": "AB12CD34", "terminalId": "KIOSK-001" }`
Response:
```json
{
  "success": true,
  "result": "success",
  "employeeId": "uuid",
  "employeeName": "Ashish Pawar",
  "walletBalance": 350.00
}
```
Result values: `success | invalid | blocked | expired | rate_limited`

## Menu Endpoints
| Method | Path          | Auth  | Description               |
|--------|---------------|-------|---------------------------|
| GET    | /menu         | None  | All categories with items |
| GET    | /menu/:id     | None  | Single item               |
| POST   | /menu         | Admin | Create item               |
| PATCH  | /menu/:id     | Admin | Update item               |
| DELETE | /menu/:id     | Admin | Discontinue item          |

## Order Endpoints
| Method | Path                   | Auth          | Description             |
|--------|------------------------|---------------|-------------------------|
| POST   | /orders                | None/Any      | Create order            |
| GET    | /orders                | Admin/Operator| List orders             |
| GET    | /orders/my             | Employee      | Own orders              |
| GET    | /orders/:id            | Any           | Get order details       |
| PATCH  | /orders/:id/status     | Operator+     | Update status           |
| POST   | /orders/:id/cancel     | Any           | Cancel order            |

### POST /orders
```json
{
  "customerId": "uuid",
  "orderType": "dine_in",
  "items": [{ "itemId": "uuid", "quantity": 2 }],
  "paymentMethod": "rfid_wallet",
  "terminalId": "KIOSK-001"
}
```

## Payment Endpoints
| Method | Path                      | Auth  | Description            |
|--------|---------------------------|-------|------------------------|
| POST   | /payments/gateway-order   | None  | Create Razorpay order  |
| POST   | /payments/:id/refund      | Admin | Initiate refund        |
| GET    | /payments                 | Admin | List payments          |
| POST   | /webhooks/razorpay        | None  | Razorpay webhook       |

## Wallet Endpoints
| Method | Path                   | Auth     | Description              |
|--------|------------------------|----------|--------------------------|
| GET    | /wallet/me             | Employee | Own wallet & txns        |
| GET    | /wallet/:employeeId    | Admin    | Employee wallet & txns   |
| POST   | /wallet/recharge       | Admin    | Recharge wallet          |

## Reports (Admin only)
| Method | Path                               | Params            |
|--------|------------------------------------|-------------------|
| GET    | /reports/daily-sales               | from, to (ISO)    |
| GET    | /reports/item-popularity           | from, to          |
| GET    | /reports/peak-hours                | —                 |
| GET    | /reports/payment-reconciliation    | from, to          |
| GET    | /reports/employee-consumption      | from, to          |

## Config (Admin only)
| Method | Path           | Description          |
|--------|----------------|----------------------|
| GET    | /config        | All config keys      |
| PATCH  | /config/:key   | Update config value  |

## Error Response Format
```json
{
  "success": false,
  "code": "VALIDATION_ERROR | NOT_FOUND | UNAUTHORIZED | FORBIDDEN | CONFLICT | INTERNAL_ERROR",
  "message": "Human readable message",
  "errors": [{ "field": "email", "message": "Invalid email" }]
}
```

## Pagination
All list endpoints accept `?page=1&limit=20`. Response includes `total`.
