# Sandbox response shapes

Observed on a fresh tenant. Values replaced by types. Arrays show the first item.

## POST /v1/sandbox/tenants

```json
{
  "tenant_id": "string",
  "api_key": "string",
  "ndr_events": "number"
}
```

## GET /v1/ndr?status=open&page=1&per_page=50

```json
{
  "data": [
    {
      "ndr_id": "string",
      "awb": "string",
      "brand": "string",
      "reason_code": "string",
      "courier_remark": "string",
      "attempt_no": "number",
      "attempted_at": "string",
      "payment_mode": "string",
      "cod_amount": "number",
      "customer": {
        "name": "string",
        "phone": "string",
        "preferred_language": null
      },
      "address": {
        "line1": "string",
        "city": "string",
        "pincode": "string"
      },
      "items": [
        {
          "sku": "string",
          "name": "string",
          "qty": "number"
        }
      ]
    }
  ],
  "page": "number",
  "per_page": "number",
  "total": "number",
  "next_page": "number"
}
```

## GET /v1/shipments/{awb}

```json
{
  "awb": "string",
  "brand": "string",
  "status": "string",
  "payment_mode": "string",
  "cod_amount": "number",
  "address": {
    "line1": "string",
    "city": "string",
    "pincode": "string"
  },
  "next_attempt": null,
  "opted_out": "boolean",
  "timeline": [
    {
      "at": "string",
      "event": "string",
      "detail": "string"
    }
  ]
}
```

## GET /v1/pincodes/{pin}

```json
{
  "pincode": "string",
  "valid": "boolean",
  "serviceable": "boolean"
}
```

## POST /v1/sandbox/ndr

```json
{
  "ndr_id": "string",
  "awb": "string",
  "brand": "string",
  "reason_code": "string",
  "courier_remark": "string",
  "attempt_no": "number",
  "attempted_at": "string",
  "payment_mode": "string",
  "cod_amount": "number",
  "customer": {
    "name": "string",
    "phone": "string",
    "preferred_language": "string"
  },
  "address": {
    "line1": "string",
    "city": "string",
    "pincode": "string"
  },
  "items": [
    {
      "sku": "string",
      "name": "string",
      "qty": "number"
    }
  ]
}
```

## POST /v1/shipments/{awb}/reattempt

```json
{
  "awb": "string",
  "status": "string",
  "next_attempt": {
    "date": "string",
    "slot": "string"
  },
  "address": {
    "line1": "string",
    "city": "string",
    "pincode": "string"
  },
  "payment_mode": "string",
  "payment_link": null,
  "opted_out": "boolean"
}
```

## GET /v1/shipments/{awb}

```json
{
  "awb": "string",
  "brand": "string",
  "status": "string",
  "payment_mode": "string",
  "cod_amount": "number",
  "address": {
    "line1": "string",
    "city": "string",
    "pincode": "string"
  },
  "next_attempt": {
    "date": "string",
    "slot": "string"
  },
  "opted_out": "boolean",
  "timeline": [
    {
      "at": "string",
      "event": "string",
      "detail": "string"
    }
  ]
}
```

## POST /v1/shipments/{awb}/payment-mode

```json
{
  "awb": "string",
  "status": "string",
  "next_attempt": null,
  "address": {
    "line1": "string",
    "city": "string",
    "pincode": "string"
  },
  "payment_mode": "string",
  "payment_link": "string",
  "opted_out": "boolean"
}
```

## POST /v1/shipments/{awb}/rto

```json
{
  "awb": "string",
  "status": "string",
  "next_attempt": null,
  "address": {
    "line1": "string",
    "city": "string",
    "pincode": "string"
  },
  "payment_mode": "string",
  "payment_link": null,
  "opted_out": "boolean"
}
```

## POST /v1/shipments/{awb}/opt-out

```json
{
  "awb": "string",
  "status": "string",
  "next_attempt": null,
  "address": {
    "line1": "string",
    "city": "string",
    "pincode": "string"
  },
  "payment_mode": "string",
  "payment_link": null,
  "opted_out": "boolean"
}
```

## POST /v1/shipments/{awb}/address

```json
{
  "awb": "string",
  "status": "string",
  "next_attempt": null,
  "address": {
    "line1": "string",
    "landmark": "string",
    "city": "string",
    "pincode": "string"
  },
  "payment_mode": "string",
  "payment_link": null,
  "opted_out": "boolean"
}
```

## GET /v1/ndr?status=closed&page=1&per_page=50

```json
{
  "data": [
    {
      "ndr_id": "string",
      "awb": "string",
      "brand": "string",
      "reason_code": "string",
      "courier_remark": "string",
      "attempt_no": "number",
      "attempted_at": "string",
      "payment_mode": "string",
      "cod_amount": "number",
      "customer": {
        "name": "string",
        "phone": "string",
        "preferred_language": null
      },
      "address": {
        "line1": "string",
        "city": "string",
        "pincode": "string"
      },
      "items": [
        {
          "sku": "string",
          "name": "string",
          "qty": "number"
        }
      ]
    }
  ],
  "page": "number",
  "per_page": "number",
  "total": "number",
  "next_page": null
}
```

