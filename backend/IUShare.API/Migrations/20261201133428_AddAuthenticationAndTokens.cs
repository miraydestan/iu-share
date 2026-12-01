using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IUShare.API.Migrations
{
    /// <inheritdoc />
    public partial class AddAuthenticationAndTokens : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "email_verified_at_utc",
                table: "users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.Sql(
                """
                UPDATE users
                SET email_verified_at_utc = COALESCE(updated_at_utc, created_at_utc, NOW())
                WHERE is_email_verified = true
                  AND email_verified_at_utc IS NULL;
                """);

            migrationBuilder.AddColumn<int>(
                name: "failed_login_count",
                table: "users",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "lockout_end_utc",
                table: "users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "password_changed_at_utc",
                table: "users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "token_version",
                table: "users",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "email_verification_tokens",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    email = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    token_hash = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    expires_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    consumed_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    revoked_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    attempt_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_email_verification_tokens", x => x.id);
                    table.CheckConstraint("ck_email_verification_tokens_attempt_count_non_negative", "attempt_count >= 0");
                    table.CheckConstraint("ck_email_verification_tokens_consumed_after_created", "consumed_at_utc IS NULL OR consumed_at_utc >= created_at_utc");
                    table.CheckConstraint("ck_email_verification_tokens_consumed_or_revoked_only", "consumed_at_utc IS NULL OR revoked_at_utc IS NULL");
                    table.CheckConstraint("ck_email_verification_tokens_email_lowercase", "email = lower(email)");
                    table.CheckConstraint("ck_email_verification_tokens_expires_after_created", "expires_at_utc > created_at_utc");
                    table.CheckConstraint("ck_email_verification_tokens_revoked_after_created", "revoked_at_utc IS NULL OR revoked_at_utc >= created_at_utc");
                    table.CheckConstraint("ck_email_verification_tokens_token_hash_not_blank", "length(btrim(token_hash)) > 0");
                    table.ForeignKey(
                        name: "fk_email_verification_tokens_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "password_reset_tokens",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    token_hash = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    expires_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    consumed_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    revoked_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    attempt_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    requested_by_ip = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_password_reset_tokens", x => x.id);
                    table.CheckConstraint("ck_password_reset_tokens_attempt_count_non_negative", "attempt_count >= 0");
                    table.CheckConstraint("ck_password_reset_tokens_consumed_after_created", "consumed_at_utc IS NULL OR consumed_at_utc >= created_at_utc");
                    table.CheckConstraint("ck_password_reset_tokens_consumed_or_revoked_only", "consumed_at_utc IS NULL OR revoked_at_utc IS NULL");
                    table.CheckConstraint("ck_password_reset_tokens_expires_after_created", "expires_at_utc > created_at_utc");
                    table.CheckConstraint("ck_password_reset_tokens_revoked_after_created", "revoked_at_utc IS NULL OR revoked_at_utc >= created_at_utc");
                    table.CheckConstraint("ck_password_reset_tokens_token_hash_not_blank", "length(btrim(token_hash)) > 0");
                    table.ForeignKey(
                        name: "fk_password_reset_tokens_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "refresh_tokens",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    token_hash = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    family_id = table.Column<Guid>(type: "uuid", nullable: false),
                    replaced_by_token_id = table.Column<Guid>(type: "uuid", nullable: true),
                    expires_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    revoked_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    revoked_reason = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    device_name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    created_by_ip = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_refresh_tokens", x => x.id);
                    table.CheckConstraint("ck_refresh_tokens_expires_after_created", "expires_at_utc > created_at_utc");
                    table.CheckConstraint("ck_refresh_tokens_family_id_not_empty", "family_id <> '00000000-0000-0000-0000-000000000000'::uuid");
                    table.CheckConstraint("ck_refresh_tokens_replaced_by_not_self", "replaced_by_token_id IS NULL OR replaced_by_token_id <> id");
                    table.CheckConstraint("ck_refresh_tokens_replaced_implies_revoked", "replaced_by_token_id IS NULL OR revoked_at_utc IS NOT NULL");
                    table.CheckConstraint("ck_refresh_tokens_revoked_after_created", "revoked_at_utc IS NULL OR revoked_at_utc >= created_at_utc");
                    table.CheckConstraint("ck_refresh_tokens_revoked_reason_requires_revoked", "revoked_reason IS NULL OR revoked_at_utc IS NOT NULL");
                    table.CheckConstraint("ck_refresh_tokens_token_hash_not_blank", "length(btrim(token_hash)) > 0");
                    table.ForeignKey(
                        name: "fk_refresh_tokens_refresh_tokens_replaced_by_token_id",
                        column: x => x.replaced_by_token_id,
                        principalTable: "refresh_tokens",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "fk_refresh_tokens_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.AddCheckConstraint(
                name: "ck_users_email_verification_consistency",
                table: "users",
                sql: "(is_email_verified = false AND email_verified_at_utc IS NULL) OR (is_email_verified = true AND email_verified_at_utc IS NOT NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "ck_users_failed_login_count_non_negative",
                table: "users",
                sql: "failed_login_count >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "ck_users_token_version_non_negative",
                table: "users",
                sql: "token_version >= 0");

            migrationBuilder.CreateIndex(
                name: "ix_email_verification_tokens_expires_at_utc",
                table: "email_verification_tokens",
                column: "expires_at_utc");

            migrationBuilder.CreateIndex(
                name: "ix_email_verification_tokens_user_id_created_at",
                table: "email_verification_tokens",
                columns: new[] { "user_id", "created_at_utc" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "uq_email_verification_tokens_user_id_active",
                table: "email_verification_tokens",
                column: "user_id",
                unique: true,
                filter: "consumed_at_utc IS NULL AND revoked_at_utc IS NULL");

            migrationBuilder.CreateIndex(
                name: "uq_email_verification_tokens_user_id_token_hash",
                table: "email_verification_tokens",
                columns: new[] { "user_id", "token_hash" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_password_reset_tokens_expires_at_utc",
                table: "password_reset_tokens",
                column: "expires_at_utc");

            migrationBuilder.CreateIndex(
                name: "ix_password_reset_tokens_user_id_created_at",
                table: "password_reset_tokens",
                columns: new[] { "user_id", "created_at_utc" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "uq_password_reset_tokens_user_id_active",
                table: "password_reset_tokens",
                column: "user_id",
                unique: true,
                filter: "consumed_at_utc IS NULL AND revoked_at_utc IS NULL");

            migrationBuilder.CreateIndex(
                name: "uq_password_reset_tokens_user_id_token_hash",
                table: "password_reset_tokens",
                columns: new[] { "user_id", "token_hash" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_refresh_tokens_expires_at_utc",
                table: "refresh_tokens",
                column: "expires_at_utc");

            migrationBuilder.CreateIndex(
                name: "ix_refresh_tokens_family_id",
                table: "refresh_tokens",
                column: "family_id");

            migrationBuilder.CreateIndex(
                name: "ix_refresh_tokens_user_id_active",
                table: "refresh_tokens",
                column: "user_id",
                filter: "revoked_at_utc IS NULL");

            migrationBuilder.CreateIndex(
                name: "uq_refresh_tokens_replaced_by_token_id",
                table: "refresh_tokens",
                column: "replaced_by_token_id",
                unique: true,
                filter: "replaced_by_token_id IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "uq_refresh_tokens_token_hash",
                table: "refresh_tokens",
                column: "token_hash",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "email_verification_tokens");

            migrationBuilder.DropTable(
                name: "password_reset_tokens");

            migrationBuilder.DropTable(
                name: "refresh_tokens");

            migrationBuilder.DropCheckConstraint(
                name: "ck_users_email_verification_consistency",
                table: "users");

            migrationBuilder.DropCheckConstraint(
                name: "ck_users_failed_login_count_non_negative",
                table: "users");

            migrationBuilder.DropCheckConstraint(
                name: "ck_users_token_version_non_negative",
                table: "users");

            migrationBuilder.DropColumn(
                name: "email_verified_at_utc",
                table: "users");

            migrationBuilder.DropColumn(
                name: "failed_login_count",
                table: "users");

            migrationBuilder.DropColumn(
                name: "lockout_end_utc",
                table: "users");

            migrationBuilder.DropColumn(
                name: "password_changed_at_utc",
                table: "users");

            migrationBuilder.DropColumn(
                name: "token_version",
                table: "users");
        }
    }
}
