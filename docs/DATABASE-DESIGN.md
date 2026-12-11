# Database & Financial Design — Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Source of Truth:** `docs/assignment-brief.pdf` (Pages 1–4), `docs/REQUIREMENTS.md`  
**Phase:** Phase 02 — System Architecture & Database Design  
**Database Engine:** PostgreSQL 16+

---

## 1. Schema Principles (Task 2)

1. **Normalized 3NF Schema:** Strictly models the 9 core tables (`Branches`, `Programs`, `Courses`, `ProgramCourses`, `Students`, `StudentCourses`, `Payments`, `PaymentReversals`, `BranchReceiptCounters`). No extra tables are added unnecessarily; optional `IdempotencyRecords` is evaluated in `DECISIONS.md` and omitted to keep core schema lean unless explicitly requested.
2. **Primary Keys:** `uuid` (generated in app via `Guid.NewGuid()` / `Guid.CreateVersion7()`) for all business entities (`Branches`, `Programs`, `Courses`, `Students`, `StudentCourses`, `Payments`, `PaymentReversals`) so keys are unguessable and multi-instance friendly; `BranchReceiptCounters` uses `BranchId` (`uuid`) as both PK and FK (1:1 with `Branches`).
3. **Whole-Taka Monetary Storage:** All Taka columns use `bigint` (`Int64` in C#) so individual fees, payments, and aggregated branch collection sums are guaranteed exact whole Taka and immune to 32-bit integer overflow (`2.14B`).
4. **Immutable Ledger & Delete Restrictions:** Every foreign key uses `ON DELETE RESTRICT`. Financial entities (`Students`, `StudentCourses`, `Payments`, `PaymentReversals`, `BranchReceiptCounters`) are never deleted; updates to `Payments` amount/receipt/branch/receivedAt are forbidden by application design and DB rules.
5. **Timestamps:** Stored as PostgreSQL `timestamptz` (`timestamp with time zone`, UTC). Business-date queries convert using `Asia/Dhaka` (`UTC+6`).

---

## 2. Table Definitions

### 2.1 `Branches`
Represents physical training center branches.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `Id` | `uuid` | `PK` | Primary key |
| `Code` | `varchar(2)` | `NOT NULL`, `UNIQUE`, `CHECK ("Code" ~ '^[0-9]{2}$' AND "Code" <> '00')` | Two-digit zero-padded branch code (`01`–`99`) used as prefix of the 10-digit receipt number (see `RECEIPT-DESIGN.md` & `DECISIONS.md`) |
| `Name` | `varchar(120)` | `NOT NULL` | Display name (e.g., `"Dhaka Main"`) |
| `CreatedAt` | `timestamptz` | `NOT NULL` | UTC creation timestamp |

- **Unique Indexes:**
  - `UX_Branches_Code` on `("Code")`
  - `UX_Branches_Name_Lower` on `(LOWER(BTRIM("Name")))` — prevents duplicate branch names differing only by case/whitespace.

---

### 2.2 `Programs`
Represents training programs / batches (e.g., `"Web Development - Spring 2027 Batch"`).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `Id` | `uuid` | `PK` | Primary key |
| `Name` | `varchar(150)` | `NOT NULL` | Program title |
| `CreatedAt` | `timestamptz` | `NOT NULL` | UTC creation timestamp |

- **Unique Indexes:**
  - `UX_Programs_Name_Lower` on `(LOWER(BTRIM("Name")))`

---

### 2.3 `Courses`
Represents individual courses and their **current** fee for future admissions.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `Id` | `uuid` | `PK` | Primary key (referenced directly by `PATCH /courses/{courseId}`) |
| `Name` | `varchar(150)` | `NOT NULL` | Course title (e.g., `"Frontend"`, `"Backend"`) |
| `CurrentFee` | `bigint` | `NOT NULL`, `CHECK ("CurrentFee" > 0)` | Whole-Taka current fee for **future** admissions only |
| `CreatedAt` | `timestamptz` | `NOT NULL` | UTC creation timestamp |
| `UpdatedAt` | `timestamptz` | `NOT NULL` | Last fee update UTC timestamp |

> **Why `Courses` + `ProgramCourses` both exist:** `ProgramCourses` cleanly models the normalized association between `Programs` and `Courses` (allowing future reuse or multi-program course mapping if needed), while keeping `CurrentFee` on `Courses` directly satisfies `PATCH /courses/{courseId}` and `GET /programs` cleanly. Within `POST /programs`, each submitted course creates a `Courses` row and its `ProgramCourses` link atomically, with `ProgramCourses` guaranteeing `(ProgramId, CourseId)` uniqueness and preventing duplicate course names within the same program.

---

### 2.4 `ProgramCourses`
Normalized join table linking `Programs` to `Courses`.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `ProgramId` | `uuid` | `PK (composite)`, `FK -> Programs("Id") ON DELETE RESTRICT` | Owning program |
| `CourseId` | `uuid` | `PK (composite)`, `FK -> Courses("Id") ON DELETE RESTRICT` | Linked course |

- **Primary Key:** `PK_ProgramCourses` on `("ProgramId", "CourseId")`
- **Indexes:**
  - `IX_ProgramCourses_CourseId` on `("CourseId")`

---

### 2.5 `Students`
Represents an admitted student and their **immutable admission fee snapshot**.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `Id` | `uuid` | `PK` | Primary key (locked via `FOR UPDATE` on payment & reversal) |
| `AdmissionBranchId` | `uuid` | `NOT NULL`, `FK -> Branches("Id") ON DELETE RESTRICT` | Branch where student was admitted (supports Bonus Branch Due Report) |
| `ProgramId` | `uuid` | `NOT NULL`, `FK -> Programs("Id") ON DELETE RESTRICT` | Enrolled program |
| `Name` | `varchar(150)` | `NOT NULL` | Student full name |
| `Mobile` | `varchar(30)` | `NOT NULL` | Student mobile number (indexed for search) |
| `DiscountPercent` | `numeric(5,2)` | `NOT NULL`, `CHECK ("DiscountPercent" >= 0 AND "DiscountPercent" <= 100)` | 0.00 to 100.00, max 2 decimal places |
| `TotalFee` | `bigint` | `NOT NULL`, `CHECK ("TotalFee" > 0)` | Immutable sum of `StudentCourses.FeeSnapshot` |
| `TotalDiscount` | `bigint` | `NOT NULL`, `CHECK ("TotalDiscount" >= 0 AND "TotalDiscount" <= "TotalFee")` | Immutable `RoundAwayFromZero(TotalFee * DiscountPercent / 100)` |
| `TotalPayable` | `bigint` | `NOT NULL`, `CHECK ("TotalPayable" = "TotalFee" - "TotalDiscount")` | Immutable net payable in whole Taka |
| `AdmittedAt` | `timestamptz` | `NOT NULL` | UTC admission timestamp |

> **Why `TotalPaid` and `Due` are NOT stored columns on `Students`:** Storing denormalized `TotalPaid`/`Due` creates a risk of drift from `Payments` and `PaymentReversals`. Instead, `due` is always computed inside the `Students` row lock directly from `TotalPayable - COALESCE(SUM(non-reversed payments), 0)`, guaranteeing a single source of truth.

- **Indexes:**
  - `IX_Students_AdmissionBranchId_ProgramId` on `("AdmissionBranchId", "ProgramId")` (optimizes Bonus Branch Due Report)
  - `IX_Students_AdmittedAt` on `("AdmittedAt" DESC)`
  - `IX_Students_Mobile` on `("Mobile")`
  - `IX_Students_Name_Lower` on `(LOWER("Name"))` (fast case-insensitive name/mobile search in `GET /students`, plus optional `pg_trgm` GIN index if installed).

---

### 2.6 `StudentCourses`
Immutable per-course financial snapshot captured at student admission.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `Id` | `uuid` | `PK` | Primary key |
| `StudentId` | `uuid` | `NOT NULL`, `FK -> Students("Id") ON DELETE RESTRICT` | Admitted student |
| `ProgramId` | `uuid` | `NOT NULL` | Program ID at admission |
| `CourseId` | `uuid` | `NOT NULL` | Course ID at admission |
| `CourseNameSnapshot` | `varchar(150)` | `NOT NULL` | Course name frozen at admission |
| `FeeSnapshot` | `bigint` | `NOT NULL`, `CHECK ("FeeSnapshot" > 0)` | Course fee frozen at admission |
| `DiscountAllocated` | `bigint` | `NOT NULL`, `CHECK ("DiscountAllocated" >= 0 AND "DiscountAllocated" <= "FeeSnapshot")` | Allocated integer discount for this course |
| `PayableAmount` | `bigint` | `NOT NULL`, `CHECK ("PayableAmount" = "FeeSnapshot" - "DiscountAllocated")` | `FeeSnapshot - DiscountAllocated` |

- **Foreign Keys:**
  - `FK_StudentCourses_Students` (`StudentId` -> `Students.Id`, `ON DELETE RESTRICT`)
  - `FK_StudentCourses_ProgramCourses` (`(ProgramId, CourseId)` -> `ProgramCourses(ProgramId, CourseId)`, `ON DELETE RESTRICT`) — **database-enforced guarantee** that a student can only enroll in courses belonging to their selected program! (And `StudentId, ProgramId` aligns with `Students.ProgramId` validated in application/FK.)
- **Unique Constraints:**
  - `UX_StudentCourses_StudentId_CourseId` on `("StudentId", "CourseId")` — prevents enrolling in the same course twice.

---

### 2.7 `Payments`
Immutable append-only cash receipt records.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `Id` | `uuid` | `PK` | Primary key |
| `StudentId` | `uuid` | `NOT NULL`, `FK -> Students("Id") ON DELETE RESTRICT` | Paying student |
| `BranchId` | `uuid` | `NOT NULL`, `FK -> Branches("Id") ON DELETE RESTRICT` | Collecting branch (selected in top UI dropdown) |
| `ReceiptNumber` | `char(10)` | `NOT NULL`, `UNIQUE`, `CHECK ("ReceiptNumber" ~ '^[0-9]{10}$')` | Gapless 10-digit branch-specific receipt |
| `Amount` | `bigint` | `NOT NULL`, `CHECK ("Amount" > 0)` | Whole-Taka payment amount |
| `ReceivedAt` | `timestamptz` | `NOT NULL`, `CHECK ("ReceivedAt" <= "CreatedAt")` *(or enforced via app/UTC clock)* | Effective payment timestamp (never future) |
| `CreatedAt` | `timestamptz` | `NOT NULL` | Actual DB insertion UTC timestamp |

> Note on `CHECK ("ReceivedAt" <= "CreatedAt")`: If `ReceivedAt` is provided by user, it must be `<= serverUtcNow` (`CreatedAt`). Enforcing `ReceivedAt <= CreatedAt` (with `CreatedAt = UtcNow` captured just after validation) provides a database-level guard against future `ReceivedAt`!

- **Unique Indexes:**
  - `UX_Payments_ReceiptNumber` on `("ReceiptNumber")`
- **Indexes:**
  - `IX_Payments_StudentId_ReceivedAt` on `("StudentId", "ReceivedAt")` — fast due calculation & student ledger listing.
  - `IX_Payments_BranchId_ReceivedAt` on `("BranchId", "ReceivedAt")` — fast daily collection report queries.

---

### 2.8 `PaymentReversals`
Immutable 1-to-1 reversal records referencing `Payments`.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `Id` | `uuid` | `PK` | Primary key |
| `PaymentId` | `uuid` | `NOT NULL`, `UNIQUE`, `FK -> Payments("Id") ON DELETE RESTRICT` | Enforces max 1 reversal per payment at DB level |
| `Reason` | `varchar(500)` | `NOT NULL`, `CHECK (LENGTH(BTRIM("Reason")) > 0)` | Mandatory audit reason |
| `ReversedAt` | `timestamptz` | `NOT NULL` | UTC timestamp when reversed (used for `Asia/Dhaka` collection day) |

- **Unique Indexes:**
  - `UX_PaymentReversals_PaymentId` on `("PaymentId")` — guarantees concurrent duplicate reversals cannot insert a second row; DB violation maps cleanly to `HTTP 409`.
- **Indexes:**
  - `IX_PaymentReversals_ReversedAt` on `("ReversedAt")` — fast daily reversal lookup joined with `Payments.BranchId`.

---

### 2.9 `BranchReceiptCounters`
Transactional per-branch counter table replacing PostgreSQL `SEQUENCE` to ensure zero gaps.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `BranchId` | `uuid` | `PK`, `FK -> Branches("Id") ON DELETE RESTRICT` | One counter row per branch |
| `LastSequence` | `bigint` | `NOT NULL`, `CHECK ("LastSequence" >= 0 AND "LastSequence" <= 99999999)` | Last committed 8-digit sequence (`0` initially; first receipt = `1`) |
| `UpdatedAt` | `timestamptz` | `NOT NULL` | Last increment UTC timestamp |

---

## 3. Financial Calculation & Course-Wise Allocation Design (Task 3)

### 3.1 Whole-Taka & Discount Validation
- **Money Type:** `long` (`Int64`) in C# Domain/Application; `bigint` in PostgreSQL. Zero floating-point (`float`/`double`) usage anywhere in financial code.
- **Discount Validation (`discountPercent`):**
  - Stored as `decimal` in C# and `numeric(5,2)` in PostgreSQL.
  - Validated: `0m <= discountPercent <= 100m`.
  - Scale check: `decimal.Round(discountPercent, 2) == discountPercent` (rejects `12.345` with `400 Bad Request`).

### 3.2 Total Discount Rounding (`MidpointAwayFromZero`)
Per PDF p.3 §1.5:
```csharp
long totalFee = selectedCourses.Sum(c => c.Fee);
decimal rawTotalDiscount = (totalFee * discountPercent) / 100m;
long totalDiscount = (long)Math.Round(rawTotalDiscount, 0, MidpointRounding.AwayFromZero);
long totalPayable = totalFee - totalDiscount;
```
**Verification against brief example:**  
If `totalFee = 875` and `discountPercent = 10`: `875 * 10 / 100m = 87.5m` -> `Math.Round(87.5m, 0, MidpointRounding.AwayFromZero) = 88`. Matches PDF example (`৮৭.৫ থেকে ৮৮`).

### 3.3 Course-Wise Discount Allocation (Largest Remainder / Hamilton Method)
PDF p.2 §1.3 requires showing **course-wise fee, discount, and payable** after saving admission. Rounding each course independently can violate `SUM(courseDiscounts) == totalDiscount`. We enforce exact reconciliation using the **Largest Remainder Method**:

1. For each selected course $i \in \{1 \dots k\}$ (ordered deterministically by `CourseId ASC` for remainder tie-breaking):
   - $\text{exact}_i = \frac{\text{fee}_i \times \text{discountPercent}}{100}$ (in `decimal`)
   - $\text{floor}_i = \lfloor \text{exact}_i \rfloor$
   - $\text{rem}_i = \text{exact}_i - \text{floor}_i$
2. Compute remainder Taka to distribute:
   $$\Delta = \text{totalDiscount} - \sum_{i=1}^{k} \text{floor}_i$$
   **Mathematical Guarantee:** Since $\text{floor}_i \le \text{exact}_i$, $\sum \text{floor}_i \le \sum \text{exact}_i = \text{rawTotalDiscount}$. Since $\sum \text{floor}_i$ is an integer, $\sum \text{floor}_i \le \lfloor \text{rawTotalDiscount} \rfloor \le \text{totalDiscount}$. Therefore $0 \le \Delta \le k$ **always** holds (and since $\text{totalDiscount} \le \text{totalFee}$ and each $\text{fee}_i \ge \text{floor}_i$, distributing $+1$ to courses with $\text{rem}_i > 0$ — or top $\Delta$ remainders — never exceeds $\text{fee}_i$!).
   *(Wait—double-check the $\text{fee}_i$ bound! If $\text{rem}_i > 0$, then $\text{exact}_i > \text{floor}_i$. Since $\text{discountPercent} \le 100$, $\text{exact}_i \le \text{fee}_i$. Therefore $\text{floor}_i < \text{exact}_i \le \text{fee}_i$, so $\text{floor}_i + 1 \le \text{fee}_i$ strictly! And how many courses can have $\text{rem}_i > 0$? Wait: if $\text{totalDiscount} = \lfloor \text{rawTotalDiscount} \rfloor$ or $\lceil \text{rawTotalDiscount} \rceil$: if $\text{rawTotalDiscount}$ is an integer, $\Delta \le$ count of courses with $\text{rem}_i > 0$. What if $\text{rawTotalDiscount}$ is NOT an integer? Then at least one course has $\text{rem}_i > 0$, and since $\sum \text{rem}_i = \text{rawTotalDiscount} - \sum \text{floor}_i$, we have $\Delta = \text{round}(\sum \text{rem}_i) \le \lceil \sum \text{rem}_i \rceil \le$ count of courses with $\text{rem}_i > 0$ because each $\text{rem}_i < 1$! Therefore, every course receiving $+1$ strictly satisfies $\text{rem}_i > 0 \implies \text{floor}_i + 1 \le \text{fee}_i$!)*
3. Sort courses by `rem_i DESC, CourseId ASC`, add `+1` to the first $\Delta$ courses.
4. Set `PayableAmount_i = FeeSnapshot_i - DiscountAllocated_i`.

**Worked Example:**  
2 courses: Course A (`1050` Tk), Course B (`1050` Tk), `discountPercent = 15%`.
- `totalFee = 2100`, `rawTotalDiscount = 315.00m`, `totalDiscount = 315`.
- Course A: `exact = 157.5`, `floor = 157`, `rem = 0.5`.
- Course B: `exact = 157.5`, `floor = 157`, `rem = 0.5`.
- `Delta = 315 - (157 + 157) = 1`.
- Sorted by `(rem DESC, CourseId ASC)`: Course A gets `+1` (`158`), Course B stays `157`.
- `158 + 157 = 315 == totalDiscount`; Payables: `892 + 893 = 1785 == totalPayable`. Zero rounding discrepancy!
