using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace StudentFeeDueLedger.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPaymentIdempotencyAndThreeDigitBranchCode : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_BranchReceiptCounters_LastSequence_Bounds",
                table: "BranchReceiptCounters");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Branches_Code_Format",
                table: "Branches");

            migrationBuilder.AlterColumn<string>(
                name: "Code",
                table: "Branches",
                type: "character varying(3)",
                maxLength: 3,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(2)",
                oldMaxLength: 2);

            migrationBuilder.Sql(
                "UPDATE \"Branches\" SET \"Code\" = LPAD(\"Code\", 3, '0') WHERE LENGTH(\"Code\") = 2;");

            migrationBuilder.CreateTable(
                name: "PaymentIdempotencyRecords",
                columns: table => new
                {
                    IdempotencyKey = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    StudentId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequestHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    PaymentId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PaymentIdempotencyRecords", x => x.IdempotencyKey);
                    table.ForeignKey(
                        name: "FK_PaymentIdempotencyRecords_Payments_PaymentId",
                        column: x => x.PaymentId,
                        principalTable: "Payments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_BranchReceiptCounters_LastSequence_Bounds",
                table: "BranchReceiptCounters",
                sql: "\"LastSequence\" >= 0 AND \"LastSequence\" <= 9999999");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Branches_Code_Format",
                table: "Branches",
                sql: "\"Code\" ~ '^[0-9]{3}$' AND \"Code\" <> '000'");

            migrationBuilder.CreateIndex(
                name: "IX_PaymentIdempotencyRecords_PaymentId",
                table: "PaymentIdempotencyRecords",
                column: "PaymentId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PaymentIdempotencyRecords");

            migrationBuilder.DropCheckConstraint(
                name: "CK_BranchReceiptCounters_LastSequence_Bounds",
                table: "BranchReceiptCounters");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Branches_Code_Format",
                table: "Branches");

            migrationBuilder.AlterColumn<string>(
                name: "Code",
                table: "Branches",
                type: "character varying(2)",
                maxLength: 2,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(3)",
                oldMaxLength: 3);

            migrationBuilder.AddCheckConstraint(
                name: "CK_BranchReceiptCounters_LastSequence_Bounds",
                table: "BranchReceiptCounters",
                sql: "\"LastSequence\" >= 0 AND \"LastSequence\" <= 99999999");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Branches_Code_Format",
                table: "Branches",
                sql: "\"Code\" ~ '^[0-9]{2}$' AND \"Code\" <> '00'");
        }
    }
}
