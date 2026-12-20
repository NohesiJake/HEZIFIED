# Diagnostic reply compatibility in DEV04

This is an offline compatibility contract for the existing HEZIFIED reader. The tests use invented numeric vectors. An accepted shape establishes decoder behavior only. No B58 or S58 controller, gateway or calibration is qualified by these tests.

## Fixed records

A service 01 reply must start with 41 and the requested PID. A service 22 reply must start with 62 and both requested identifier bytes. Lengths below exclude that header. The reader checks the whole record before selecting a field. A negative response is exactly three bytes with the original service and a refusal code. It never yields a measurement.

| Source family | Payload bytes | Basis and limit |
|---|---|---|
| Standard single-byte PIDs 06–0B, 0E, 0F, 11, 33, 49, 52, 5C | 1 | Current-data definition used by the manifest or supported-PID observer. F4 equivalents use the same payload. |
| PIDs 10, 22, 23, 44, 59 | 2 | Complete scalar under the same contract. |
| PIDs 00, 20, 40 | 4 | Exact 32-bit support bitmaps. |
| PIDs 24 and 34 | 4 | Ratio is the first two bytes. The second field must also be present. |
| PID 70 | 10 | The two-byte setpoint starts at offset 1. Actual starts at offset 3. |
| PIDs 77 and 87 | 5 | The selected charge temperature or absolute pressure starts at offset 1. |
| Transfer case DB32 | 8 | Actual and target with qualifiers. The signed actual torque uses the first two bytes. |
| BMW 58F3, 5463, 4AB0 and 5813, 550D | 2 for the first three, 1 for the last two | Configured legacy scalar widths. A field definition alone cannot establish all software-specific record lengths. |
| BMW 580B, 480C, 6000 and DA12 | 2, 2, 1 and 1 respectively | **Open compatibility risk.** These are the extractable sizes in the existing manifest. Evidence for the complete record on each variant is missing. DA12 was already a provisional source. |
| Proposed 4436, 4201, 4A36 and 554C | 2, 2, 1 and 1 respectively | Reference field definitions only. The application has no approved profile. Exact wire lengths remain unverified. |

The configured values and units are recorded in [the signal reference](SIGNALS.md). [DME evidence](DME-CHANNELS.md) links the pinned catalog and the PID and transfer-case references. The generic catalog decoder in [sgbd.js](../kit/runtime/sgbd.js) can extract one field from a longer record. Its minimum-length check does not establish that an arbitrary suffix in a single-request reply belongs to that field. There is no verified alternate scalar length or padding convention in the available material. The compatibility policy therefore rejects unknown suffixes, including zero, and preserves all existing candidate fallbacks. Any future variant needs a full definition, unambiguous selector and independent fixtures for that exact format before acceptance.

The frozen manifest rounds the percentage factor for PIDs 11 and 49 to 0.392157. Byte 255 would compute 100.000035 and be rejected by the 100 maximum. Only that endpoint of those four exact definitions is restored to 100. Byte 254 and all other factors and range checks are unchanged. This is independent of pressure or temperature thresholds.

## Variable records and rejection behavior

- A service 06 monitor response starts with 46. Each nine-byte record begins with the requested monitor ID. A 62 F6 response echoes the monitor ID once in the header and then has eight-byte records. One or more complete records are accepted. A different repeated ID or a partial final record invalidates the entire reply. A local cap of 256 tests per monitor bounds memory. Each test ID is one byte.
- A monitor availability bitmap contains exactly four data bytes. The same decoder checks physical and functional replies. No extra reads are required.
- Invalid definitions, out-of-bounds fields, non-byte values, bad headers, incomplete records and excess data yield no reading. A validated fallback may still supply the signal. If all ordinary dashboard candidates fail validation, Signal Health reports Invalid. Refusals, a missing reply and expired data retain distinct handling. No raw transport exception text is displayed.

## Independent evidence

Against f12edf4 the 42 legacy candidates and four proposed definitions all accept the same complete fixture records. The old reader would also decode 46 overlong vectors and 11 truncated compound vectors. The reader introduced in ca656a1 and this revision reject those malformed shapes. A transport that pre-filters mismatched replies does not replace validation at the reader boundary.

[The regression suite](../tests/test_reply_formats.js) tests all 42 candidates plus 14 other definitions with arrays, typed arrays and buffers, partial and oversized records, wrong identifiers, mismatched services, malformed bytes, refusals, fallback and monitor lists. [The app replay](../tests/test_field_readouts.js) covers an invalid intake reading followed by recovery through the existing alternative. Future qualification must establish complete record boundaries separately for each affected software variant. Only anonymized schema evidence belongs here.

## Multi-field support masks

After checking the positive response header and exact payload size, require support in payload byte A. The existing 70 and F470 readers use A0 for commanded A in B-C and A1 for measured A in D-E. F477 cooler bank 1 sensor 1 uses A0 for B. F487 manifold sensor A uses A0 for B-C. Other bits cannot validate those fields. The fixed vectors in the reply-format tests exercise all byte A values for each configured path. This only checks the existing decoder contract. It does not verify fitment, physical pressure location or external channel equivalence.
