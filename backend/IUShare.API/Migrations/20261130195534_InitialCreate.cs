using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IUShare.API.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "users",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    email = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    password_hash = table.Column<string>(type: "character varying(512)", maxLength: 512, nullable: true),
                    full_name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    university = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false, defaultValue: "İstanbul Üniversitesi"),
                    faculty = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    department = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    grade = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    avatar_url = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    role = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false, defaultValue: "Student"),
                    is_email_verified = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    is_verified_student = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    is_active = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    last_login_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_users", x => x.id);
                    table.CheckConstraint("ck_users_email_lowercase", "email = lower(email)");
                });

            migrationBuilder.CreateTable(
                name: "listings",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    owner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    title = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    description = table.Column<string>(type: "text", nullable: false),
                    category = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    type = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    status = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false, defaultValue: "Active"),
                    condition = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: true),
                    price = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: true),
                    currency = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false, defaultValue: "TRY"),
                    is_free = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    rental_period = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: true),
                    duration_text = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    duration_days = table.Column<int>(type: "integer", nullable: true),
                    location = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    view_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    is_deleted = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    deleted_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_listings", x => x.id);
                    table.CheckConstraint("ck_listings_borrow_need_rules", "type <> 'BorrowNeed' OR (is_free = true AND price IS NULL AND rental_period IS NULL AND condition IS NULL)");
                    table.CheckConstraint("ck_listings_duration_days_positive", "duration_days IS NULL OR duration_days > 0");
                    table.CheckConstraint("ck_listings_price_non_negative", "price IS NULL OR price >= 0");
                    table.CheckConstraint("ck_listings_rent_rules", "type <> 'Rent' OR (condition IS NOT NULL AND is_free = false AND price IS NOT NULL AND price > 0 AND rental_period IS NOT NULL)");
                    table.CheckConstraint("ck_listings_sale_rules", "type <> 'Sale' OR (condition IS NOT NULL AND rental_period IS NULL AND ((is_free = true AND price IS NULL) OR (is_free = false AND price IS NOT NULL AND price > 0)))");
                    table.CheckConstraint("ck_listings_view_count_non_negative", "view_count >= 0");
                    table.ForeignKey(
                        name: "fk_listings_users_owner_id",
                        column: x => x.owner_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "notifications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    actor_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    type = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    title = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    body = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    reference_type = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    reference_id = table.Column<Guid>(type: "uuid", nullable: true),
                    is_read = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    read_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_notifications", x => x.id);
                    table.CheckConstraint("ck_notifications_reference_pair", "(reference_type IS NULL AND reference_id IS NULL) OR (reference_type IS NOT NULL AND reference_id IS NOT NULL)");
                    table.ForeignKey(
                        name: "fk_notifications_users_actor_user_id",
                        column: x => x.actor_user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "fk_notifications_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "borrow_requests",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    listing_id = table.Column<Guid>(type: "uuid", nullable: false),
                    borrower_id = table.Column<Guid>(type: "uuid", nullable: false),
                    lender_id = table.Column<Guid>(type: "uuid", nullable: false),
                    initiated_by_user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    status = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false, defaultValue: "Pending"),
                    requested_start_date_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    requested_end_date_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    requested_duration_days = table.Column<int>(type: "integer", nullable: true),
                    requested_duration_text = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    message = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    response_note = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    responded_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_borrow_requests", x => x.id);
                    table.CheckConstraint("ck_borrow_requests_date_range", "(requested_start_date_utc IS NULL AND requested_end_date_utc IS NULL) OR (requested_start_date_utc IS NOT NULL AND requested_end_date_utc IS NOT NULL AND requested_end_date_utc > requested_start_date_utc)");
                    table.CheckConstraint("ck_borrow_requests_distinct_users", "borrower_id <> lender_id");
                    table.CheckConstraint("ck_borrow_requests_duration_days_positive", "requested_duration_days IS NULL OR requested_duration_days > 0");
                    table.CheckConstraint("ck_borrow_requests_initiator_is_participant", "initiated_by_user_id = borrower_id OR initiated_by_user_id = lender_id");
                    table.ForeignKey(
                        name: "fk_borrow_requests_listings_listing_id",
                        column: x => x.listing_id,
                        principalTable: "listings",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_borrow_requests_users_borrower_id",
                        column: x => x.borrower_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_borrow_requests_users_initiated_by_user_id",
                        column: x => x.initiated_by_user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_borrow_requests_users_lender_id",
                        column: x => x.lender_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "conversations",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    listing_id = table.Column<Guid>(type: "uuid", nullable: false),
                    listing_owner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    participant_user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    last_message_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_conversations", x => x.id);
                    table.CheckConstraint("ck_conversations_distinct_participants", "listing_owner_id <> participant_user_id");
                    table.ForeignKey(
                        name: "fk_conversations_listings_listing_id",
                        column: x => x.listing_id,
                        principalTable: "listings",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_conversations_users_listing_owner_id",
                        column: x => x.listing_owner_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_conversations_users_participant_user_id",
                        column: x => x.participant_user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "favorites",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    listing_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_favorites", x => x.id);
                    table.ForeignKey(
                        name: "fk_favorites_listings_listing_id",
                        column: x => x.listing_id,
                        principalTable: "listings",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_favorites_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "listing_images",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    listing_id = table.Column<Guid>(type: "uuid", nullable: false),
                    image_url = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    storage_key = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    content_type = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    file_size_bytes = table.Column<long>(type: "bigint", nullable: true),
                    display_order = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    is_primary = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_listing_images", x => x.id);
                    table.CheckConstraint("ck_listing_images_display_order_non_negative", "display_order >= 0");
                    table.CheckConstraint("ck_listing_images_file_size_positive", "file_size_bytes IS NULL OR file_size_bytes > 0");
                    table.ForeignKey(
                        name: "fk_listing_images_listings_listing_id",
                        column: x => x.listing_id,
                        principalTable: "listings",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "borrow_transactions",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    borrow_request_id = table.Column<Guid>(type: "uuid", nullable: false),
                    listing_id = table.Column<Guid>(type: "uuid", nullable: false),
                    status = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false, defaultValue: "AwaitingHandover"),
                    agreed_price = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: true),
                    currency = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false, defaultValue: "TRY"),
                    handover_location = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    due_date_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    handed_over_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    borrower_confirmed_receipt_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    return_requested_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    returned_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    notes = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_borrow_transactions", x => x.id);
                    table.CheckConstraint("ck_borrow_transactions_agreed_price_non_negative", "agreed_price IS NULL OR agreed_price >= 0");
                    table.CheckConstraint("ck_borrow_transactions_return_after_handover", "returned_at_utc IS NULL OR handed_over_at_utc IS NULL OR returned_at_utc >= handed_over_at_utc");
                    table.ForeignKey(
                        name: "fk_borrow_transactions_borrow_requests_borrow_request_id",
                        column: x => x.borrow_request_id,
                        principalTable: "borrow_requests",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_borrow_transactions_listings_listing_id",
                        column: x => x.listing_id,
                        principalTable: "listings",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "messages",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    conversation_id = table.Column<Guid>(type: "uuid", nullable: false),
                    sender_id = table.Column<Guid>(type: "uuid", nullable: false),
                    reply_to_message_id = table.Column<Guid>(type: "uuid", nullable: true),
                    content = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    is_read = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    read_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    is_deleted = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    deleted_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_messages", x => x.id);
                    table.CheckConstraint("ck_messages_content_not_blank", "length(btrim(content)) > 0");
                    table.CheckConstraint("ck_messages_no_self_reply", "reply_to_message_id IS NULL OR reply_to_message_id <> id");
                    table.ForeignKey(
                        name: "fk_messages_conversations_conversation_id",
                        column: x => x.conversation_id,
                        principalTable: "conversations",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_messages_messages_reply_to_message_id",
                        column: x => x.reply_to_message_id,
                        principalTable: "messages",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "fk_messages_users_sender_id",
                        column: x => x.sender_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_borrow_requests_borrower_id_status",
                table: "borrow_requests",
                columns: new[] { "borrower_id", "status" });

            migrationBuilder.CreateIndex(
                name: "ix_borrow_requests_initiated_by_user_id",
                table: "borrow_requests",
                column: "initiated_by_user_id");

            migrationBuilder.CreateIndex(
                name: "ix_borrow_requests_lender_id_status",
                table: "borrow_requests",
                columns: new[] { "lender_id", "status" });

            migrationBuilder.CreateIndex(
                name: "ix_borrow_requests_listing_id_status",
                table: "borrow_requests",
                columns: new[] { "listing_id", "status" });

            migrationBuilder.CreateIndex(
                name: "ux_borrow_requests_active_pending",
                table: "borrow_requests",
                columns: new[] { "listing_id", "borrower_id", "lender_id" },
                unique: true,
                filter: "status = 'Pending'");

            migrationBuilder.CreateIndex(
                name: "ix_borrow_transactions_listing_id",
                table: "borrow_transactions",
                column: "listing_id");

            migrationBuilder.CreateIndex(
                name: "ix_borrow_transactions_status_due_date",
                table: "borrow_transactions",
                columns: new[] { "status", "due_date_utc" },
                filter: "due_date_utc IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "uq_borrow_transactions_borrow_request_id",
                table: "borrow_transactions",
                column: "borrow_request_id",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ux_borrow_transactions_one_active_per_listing",
                table: "borrow_transactions",
                column: "listing_id",
                unique: true,
                filter: "status NOT IN ('Returned', 'Cancelled')");

            migrationBuilder.CreateIndex(
                name: "ix_conversations_owner_last_msg",
                table: "conversations",
                columns: new[] { "listing_owner_id", "last_message_at_utc" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "ix_conversations_participant_last_msg",
                table: "conversations",
                columns: new[] { "participant_user_id", "last_message_at_utc" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "uq_conversations_listing_participant",
                table: "conversations",
                columns: new[] { "listing_id", "participant_user_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_favorites_listing_id",
                table: "favorites",
                column: "listing_id");

            migrationBuilder.CreateIndex(
                name: "ix_favorites_user_id_created_at",
                table: "favorites",
                columns: new[] { "user_id", "created_at_utc" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "uq_favorites_user_id_listing_id",
                table: "favorites",
                columns: new[] { "user_id", "listing_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_listing_images_listing_id_display_order",
                table: "listing_images",
                columns: new[] { "listing_id", "display_order" });

            migrationBuilder.CreateIndex(
                name: "ux_listing_images_one_primary_per_listing",
                table: "listing_images",
                column: "listing_id",
                unique: true,
                filter: "is_primary = true");

            migrationBuilder.CreateIndex(
                name: "ix_listings_category_status",
                table: "listings",
                columns: new[] { "category", "status" },
                filter: "is_deleted = false");

            migrationBuilder.CreateIndex(
                name: "ix_listings_duration_days",
                table: "listings",
                column: "duration_days",
                filter: "is_deleted = false AND type = 'BorrowNeed'");

            migrationBuilder.CreateIndex(
                name: "ix_listings_owner_id_created_at",
                table: "listings",
                columns: new[] { "owner_id", "created_at_utc" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "ix_listings_price",
                table: "listings",
                column: "price",
                filter: "is_deleted = false AND status = 'Active'");

            migrationBuilder.CreateIndex(
                name: "ix_listings_type_status_created_at",
                table: "listings",
                columns: new[] { "type", "status", "created_at_utc" },
                descending: new[] { false, false, true },
                filter: "is_deleted = false");

            migrationBuilder.CreateIndex(
                name: "ix_messages_conversation_id_created_at",
                table: "messages",
                columns: new[] { "conversation_id", "created_at_utc" });

            migrationBuilder.CreateIndex(
                name: "ix_messages_reply_to_message_id",
                table: "messages",
                column: "reply_to_message_id",
                filter: "reply_to_message_id IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_messages_sender_id",
                table: "messages",
                column: "sender_id");

            migrationBuilder.CreateIndex(
                name: "ix_messages_unread",
                table: "messages",
                columns: new[] { "conversation_id", "sender_id" },
                filter: "is_read = false AND is_deleted = false");

            migrationBuilder.CreateIndex(
                name: "ix_notifications_actor_user_id",
                table: "notifications",
                column: "actor_user_id",
                filter: "actor_user_id IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_notifications_user_id_created_at",
                table: "notifications",
                columns: new[] { "user_id", "created_at_utc" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "ix_notifications_user_unread",
                table: "notifications",
                column: "user_id",
                filter: "is_read = false");

            migrationBuilder.CreateIndex(
                name: "ix_users_faculty",
                table: "users",
                column: "faculty");

            migrationBuilder.CreateIndex(
                name: "ix_users_is_active",
                table: "users",
                column: "is_active");

            migrationBuilder.CreateIndex(
                name: "uq_users_email",
                table: "users",
                column: "email",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "borrow_transactions");

            migrationBuilder.DropTable(
                name: "favorites");

            migrationBuilder.DropTable(
                name: "listing_images");

            migrationBuilder.DropTable(
                name: "messages");

            migrationBuilder.DropTable(
                name: "notifications");

            migrationBuilder.DropTable(
                name: "borrow_requests");

            migrationBuilder.DropTable(
                name: "conversations");

            migrationBuilder.DropTable(
                name: "listings");

            migrationBuilder.DropTable(
                name: "users");
        }
    }
}
