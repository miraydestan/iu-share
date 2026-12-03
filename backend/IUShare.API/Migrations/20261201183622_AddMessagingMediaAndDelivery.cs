using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IUShare.API.Migrations
{
    /// <inheritdoc />
    public partial class AddMessagingMediaAndDelivery : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_messages_content_not_blank",
                table: "messages");

            migrationBuilder.AddColumn<Guid>(
                name: "client_message_id",
                table: "messages",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "delivered_at_utc",
                table: "messages",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "has_attachments",
                table: "messages",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "message_attachments",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    message_id = table.Column<Guid>(type: "uuid", nullable: false),
                    conversation_id = table.Column<Guid>(type: "uuid", nullable: false),
                    uploader_id = table.Column<Guid>(type: "uuid", nullable: false),
                    storage_key = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    original_file_name = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    content_type = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    file_size_bytes = table.Column<long>(type: "bigint", nullable: false),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_message_attachments", x => x.id);
                    table.CheckConstraint("ck_message_attachments_file_size_positive", "file_size_bytes > 0");
                    table.ForeignKey(
                        name: "fk_message_attachments_conversations_conversation_id",
                        column: x => x.conversation_id,
                        principalTable: "conversations",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_message_attachments_messages_message_id",
                        column: x => x.message_id,
                        principalTable: "messages",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_message_attachments_users_uploader_id",
                        column: x => x.uploader_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "uq_messages_conversation_sender_client_id",
                table: "messages",
                columns: new[] { "conversation_id", "sender_id", "client_message_id" },
                unique: true,
                filter: "client_message_id IS NOT NULL");

            migrationBuilder.AddCheckConstraint(
                name: "ck_messages_content_not_blank",
                table: "messages",
                sql: "length(btrim(content)) > 0 OR has_attachments = true");

            migrationBuilder.CreateIndex(
                name: "IX_message_attachments_uploader_id",
                table: "message_attachments",
                column: "uploader_id");

            migrationBuilder.CreateIndex(
                name: "ix_message_attachments_conversation_id",
                table: "message_attachments",
                column: "conversation_id");

            migrationBuilder.CreateIndex(
                name: "ix_message_attachments_message_id",
                table: "message_attachments",
                column: "message_id");

            migrationBuilder.CreateIndex(
                name: "uq_message_attachments_storage_key",
                table: "message_attachments",
                column: "storage_key",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "message_attachments");

            migrationBuilder.DropIndex(
                name: "uq_messages_conversation_sender_client_id",
                table: "messages");

            migrationBuilder.DropCheckConstraint(
                name: "ck_messages_content_not_blank",
                table: "messages");

            migrationBuilder.DropColumn(
                name: "client_message_id",
                table: "messages");

            migrationBuilder.DropColumn(
                name: "delivered_at_utc",
                table: "messages");

            migrationBuilder.DropColumn(
                name: "has_attachments",
                table: "messages");

            migrationBuilder.AddCheckConstraint(
                name: "ck_messages_content_not_blank",
                table: "messages",
                sql: "length(btrim(content)) > 0");
        }
    }
}
