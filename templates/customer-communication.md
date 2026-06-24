# Customer Communication Template

Use for customer-facing messages. Separate from internal technical summaries.

## Rules

- Be transparent and concise
- Never invent stock levels, refund outcomes, ETAs, or policy results
- State clearly when approval or investigation is required
- Preserve brand tone without hiding constraints
- Offer the safest valid next step when direct execution is not allowed

---

## Customer Message (Draft)

**Subject:** {{SUBJECT}}

**Status:** {{under_investigation | mitigation_in_progress | pending_approval | resolved}}

{{CUSTOMER_SAFE_MESSAGE}}

**Next step for customer:** {{SAFE_NEXT_STEP}}

---

## Internal Technical Summary (Separate — Not for Customer)

**Correlation ID:** {{CORRELATION_ID}}

**Validated facts:**
- {{FACT_1}}
- {{FACT_2}}

**Not yet confirmed (do not share with customer):**
- {{OPEN_ITEM}}

**Recommended internal action:** {{INTERNAL_ACTION}}

---

## Prohibited in Customer Messages

- Unverified root causes
- Promised refund/payment outcomes before approval
- Specific ETAs without courier confirmation
- Internal system names, error codes, or stack traces
- Other customers' data or order details
