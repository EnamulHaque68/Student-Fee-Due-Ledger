# Entity-Relationship Diagram — Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Source of Truth:** `docs/assignment-brief.pdf` (Pages 1–4), `docs/DATABASE-DESIGN.md`  
**Phase:** Phase 02 — System Architecture & Database Design

---

## 1. Visual ER Diagram

```mermaid
erDiagram
    Branches ||--|| BranchReceiptCounters : "owns 1:1 counter"
    Branches ||--o{ Students : "admits"
    Branches ||--o{ Payments : "collects"
    Programs ||--|{ ProgramCourses : "includes"
    Courses ||--o{ ProgramCourses : "assigned to"
    Programs ||--o{ Students : "enrolls"
    Students ||--|{ StudentCourses : "snapshots"
    ProgramCourses ||--o{ StudentCourses : "referenced at admission"
    Students ||--o{ Payments : "pays"
    Payments ||--o| PaymentReversals : "reversed at most once"

    Branches {
        uuid Id PK
        varchar Code UK
        varchar Name UK
        timestamptz CreatedAt
    }

    BranchReceiptCounters {
        uuid BranchId PK, FK
        bigint LastSequence
        timestamptz UpdatedAt
    }

    Programs {
        uuid Id PK
        varchar Name UK
        timestamptz CreatedAt
    }

    Courses {
        uuid Id PK
        varchar Name
        bigint CurrentFee
        timestamptz CreatedAt
        timestamptz UpdatedAt
    }

    ProgramCourses {
        uuid ProgramId PK, FK
        uuid CourseId PK, FK
    }

    Students {
        uuid Id PK
        uuid AdmissionBranchId FK
        uuid ProgramId FK
        varchar Name
        varchar Mobile
        numeric DiscountPercent
        bigint TotalFee
        bigint TotalDiscount
        bigint TotalPayable
        timestamptz AdmittedAt
    }

    StudentCourses {
        uuid Id PK
        uuid StudentId FK
        uuid ProgramId FK
        uuid CourseId FK
        varchar CourseNameSnapshot
        bigint FeeSnapshot
        bigint DiscountAllocated
        bigint PayableAmount
    }

    Payments {
        uuid Id PK
        uuid StudentId FK
        uuid BranchId FK
        char ReceiptNumber UK
        bigint Amount
        timestamptz ReceivedAt
        timestamptz CreatedAt
    }

    PaymentReversals {
        uuid Id PK
        uuid PaymentId PK_UK_FK
        varchar Reason
        timestamptz ReversedAt
    }
```

---

## 2. Relationship & Integrity Summary

| Parent Table | Child Table | Cardinality | Foreign Key & Delete Rule | Integrity Purpose |
|---|---|---|---|---|
| `Branches` | `BranchReceiptCounters` | `1 : 1` | `BranchId -> Branches.Id` (`ON DELETE RESTRICT`) | Atomic per-branch gapless receipt counter |
| `Branches` | `Students` | `1 : N` | `AdmissionBranchId -> Branches.Id` (`ON DELETE RESTRICT`) | Tracks admitting branch for Bonus Branch Due Report & audit |
| `Branches` | `Payments` | `1 : N` | `BranchId -> Branches.Id` (`ON DELETE RESTRICT`) | Collecting branch (top UI dropdown); also governs reversal branch attribution |
| `Programs` | `ProgramCourses` | `1 : N` | `ProgramId -> Programs.Id` (`ON DELETE RESTRICT`) | Maps courses belonging to a program |
| `Courses` | `ProgramCourses` | `1 : N` | `CourseId -> Courses.Id` (`ON DELETE RESTRICT`) | Normalized course link; `Courses.CurrentFee` editable via `PATCH /courses/{courseId}` |
| `Programs` | `Students` | `1 : N` | `ProgramId -> Programs.Id` (`ON DELETE RESTRICT`) | Enrolls student in a single program |
| `Students` | `StudentCourses` | `1 : N` | `StudentId -> Students.Id` (`ON DELETE RESTRICT`) | Immutable per-course admission snapshot (`FeeSnapshot`, `DiscountAllocated`, `PayableAmount`) |
| `ProgramCourses` | `StudentCourses` | `1 : N` | `(ProgramId, CourseId) -> ProgramCourses(ProgramId, CourseId)` (`ON DELETE RESTRICT`) | Prevents enrolling in courses outside the selected program |
| `Students` | `Payments` | `1 : N` | `StudentId -> Students.Id` (`ON DELETE RESTRICT`) | Append-only installment payments for a student |
| `Payments` | `PaymentReversals` | `1 : 0..1` | `PaymentId -> Payments.Id` (`ON DELETE RESTRICT`, `UNIQUE`) | Enforces at most one reversal per payment (`HTTP 409` on repeat) |
