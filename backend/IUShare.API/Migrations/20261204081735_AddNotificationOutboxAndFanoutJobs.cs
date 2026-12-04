using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IUShare.API.Migrations
{
    /// <inheritdoc />
    public partial class AddNotificationOutboxAndFanoutJobs : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "notification_fanout_jobs",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    type = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    actor_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    title = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    body = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    reference_type = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    reference_id = table.Column<Guid>(type: "uuid", nullable: false),
                    deduplication_key = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    status = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    cursor_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    processed_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    attempt_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    next_attempt_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    last_error = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    completed_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_notification_fanout_jobs", x => x.id);
                    table.CheckConstraint("ck_notification_fanout_jobs_counts_non_negative", "processed_count >= 0 AND attempt_count >= 0");
                });

            migrationBuilder.CreateTable(
                name: "push_outbox",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    notification_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    status = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    attempt_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    next_attempt_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    locked_until_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    last_error = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    processed_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_push_outbox", x => x.id);
                    table.CheckConstraint("ck_push_outbox_attempt_count_non_negative", "attempt_count >= 0");
                    table.ForeignKey(
                        name: "fk_push_outbox_notifications_notification_id",
                        column: x => x.notification_id,
                        principalTable: "notifications",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_push_outbox_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "push_deliveries",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    outbox_message_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_push_token_id = table.Column<Guid>(type: "uuid", nullable: true),
                    expo_push_token = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    status = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    ticket_id = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    receipt_check_after_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    receipt_attempt_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    error_code = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    error_message = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_push_deliveries", x => x.id);
                    table.CheckConstraint("ck_push_deliveries_receipt_attempt_count_non_negative", "receipt_attempt_count >= 0");
                    table.ForeignKey(
                        name: "fk_push_deliveries_push_outbox_outbox_message_id",
                        column: x => x.outbox_message_id,
                        principalTable: "push_outbox",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_notification_fanout_jobs_completed_at",
                table: "notification_fanout_jobs",
                column: "completed_at_utc",
                filter: "status <> 'Pending'");

            migrationBuilder.CreateIndex(
                name: "ix_notification_fanout_jobs_pending_due",
                table: "notification_fanout_jobs",
                columns: new[] { "next_attempt_at_utc", "created_at_utc" },
                filter: "status = 'Pending'");

            migrationBuilder.CreateIndex(
                name: "uq_notification_fanout_jobs_deduplication_key",
                table: "notification_fanout_jobs",
                column: "deduplication_key",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_push_deliveries_receipt_due",
                table: "push_deliveries",
                column: "receipt_check_after_utc",
                filter: "status = 'Ticketed'");

            migrationBuilder.CreateIndex(
                name: "ix_push_deliveries_user_push_token_id",
                table: "push_deliveries",
                column: "user_push_token_id",
                filter: "user_push_token_id IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "uq_push_deliveries_outbox_token",
                table: "push_deliveries",
                columns: new[] { "outbox_message_id", "expo_push_token" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_push_outbox_pending_due",
                table: "push_outbox",
                columns: new[] { "next_attempt_at_utc", "id" },
                filter: "status = 'Pending'");

            migrationBuilder.CreateIndex(
                name: "ix_push_outbox_processed_at",
                table: "push_outbox",
                column: "processed_at_utc",
                filter: "status <> 'Pending'");

            migrationBuilder.CreateIndex(
                name: "ix_push_outbox_user_id",
                table: "push_outbox",
                column: "user_id");

            migrationBuilder.CreateIndex(
                name: "uq_push_outbox_notification_id",
                table: "push_outbox",
                column: "notification_id",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "notification_fanout_jobs");

            migrationBuilder.DropTable(
                name: "push_deliveries");

            migrationBuilder.DropTable(
                name: "push_outbox");
        }
    }
}
