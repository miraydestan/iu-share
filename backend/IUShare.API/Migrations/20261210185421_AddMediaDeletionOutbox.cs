using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IUShare.API.Migrations
{
    /// <inheritdoc />
    public partial class AddMediaDeletionOutbox : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "media_deletion_outbox",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    storage_key = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    status = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    attempt_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    max_attempts = table.Column<int>(type: "integer", nullable: false, defaultValue: 6),
                    next_attempt_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    last_error = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    completed_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_media_deletion_outbox", x => x.id);
                    table.CheckConstraint("ck_media_deletion_outbox_attempt_count_non_negative", "attempt_count >= 0");
                    table.CheckConstraint("ck_media_deletion_outbox_max_attempts_positive", "max_attempts >= 1");
                });

            migrationBuilder.CreateIndex(
                name: "ix_media_deletion_outbox_status_next_attempt",
                table: "media_deletion_outbox",
                columns: new[] { "status", "next_attempt_at_utc" });

            migrationBuilder.CreateIndex(
                name: "uq_media_deletion_outbox_pending_storage_key",
                table: "media_deletion_outbox",
                column: "storage_key",
                unique: true,
                filter: "status = 'Pending'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "media_deletion_outbox");
        }
    }
}
