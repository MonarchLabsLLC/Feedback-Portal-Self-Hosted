-- Fresh installation only: no historical app routing or customer data.
BEGIN;
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('user', 'support', 'admin', 'superadmin');

-- CreateEnum
CREATE TYPE "IssueType" AS ENUM ('critical', 'bug', 'feature');

-- CreateEnum
CREATE TYPE "IssueStatus" AS ENUM ('open', 'investigating', 'planned', 'in_progress', 'back_burner', 'shipped', 'wont_fix');

-- CreateEnum
CREATE TYPE "StorageProvider" AS ENUM ('gcs');

-- CreateEnum
CREATE TYPE "IssueEventType" AS ENUM ('status_changed', 'merged', 'duplicate_merged', 'marked_as_duplicate', 'hidden', 'locked', 'unlocked', 'unhidden', 'comment_added', 'vote_added', 'assigned', 'unassigned');

-- CreateEnum
CREATE TYPE "IssueClassification" AS ENUM ('public_ticket', 'helpdesk_ticket');

-- CreateEnum
CREATE TYPE "FeedbackAgentProposalStatus" AS ENUM ('pending', 'executing', 'completed', 'rejected', 'expired', 'failed');

-- CreateEnum
CREATE TYPE "FeedbackAgentExecutionStatus" AS ENUM ('executing', 'completed', 'partial', 'failed');

-- CreateEnum
CREATE TYPE "FeedbackAgentExecutionItemStatus" AS ENUM ('pending', 'executing', 'completed', 'skipped_stale', 'failed');

-- CreateEnum
CREATE TYPE "ChangelogCategory" AS ENUM ('bug_fix', 'new_feature');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('status_change', 'new_comment', 'staff_reply', 'mention', 'issue_merged', 'issue_shipped');

-- CreateTable
CREATE TABLE "tenants" (
    "owner_bootstrapped_at" TIMESTAMP(3),
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "auth_provider_id" TEXT,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "avatar_url" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'user',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "apps" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "description" TEXT,
    "icon_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "apps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_members" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issues" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "app_id" TEXT NOT NULL,
    "type" "IssueType" NOT NULL,
    "status" "IssueStatus" NOT NULL DEFAULT 'open',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_by_user_id" TEXT NOT NULL,
    "canonical_issue_id" TEXT,
    "assigned_to_member_id" TEXT,
    "classification" "IssueClassification" NOT NULL DEFAULT 'public_ticket',
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "is_locked" BOOLEAN NOT NULL DEFAULT false,
    "is_reviewed" BOOLEAN NOT NULL DEFAULT false,
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_votes" (
    "issue_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_votes_pkey" PRIMARY KEY ("issue_id","user_id")
);

-- CreateTable
CREATE TABLE "comments" (
    "id" TEXT NOT NULL,
    "issue_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "is_staff" BOOLEAN NOT NULL DEFAULT false,
    "is_helpdesk_reply" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comment_votes" (
    "comment_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comment_votes_pkey" PRIMARY KEY ("comment_id","user_id")
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "issue_id" TEXT,
    "comment_id" TEXT,
    "uploaded_by_user_id" TEXT NOT NULL,
    "storage_provider" "StorageProvider" NOT NULL DEFAULT 'gcs',
    "storage_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "width_px" INTEGER,
    "height_px" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "watchers" (
    "issue_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "in_app_enabled" BOOLEAN NOT NULL DEFAULT true,
    "email_enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "watchers_pkey" PRIMARY KEY ("issue_id","user_id")
);

-- CreateTable
CREATE TABLE "issue_tags" (
    "id" TEXT NOT NULL,
    "issue_id" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_events" (
    "id" TEXT NOT NULL,
    "issue_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "type" "IssueEventType" NOT NULL,
    "payload" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issue_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_embeddings" (
    "id" TEXT NOT NULL,
    "issue_id" TEXT NOT NULL,
    "embedding" vector(1536) NOT NULL,
    "content" TEXT NOT NULL,
    "model" TEXT NOT NULL DEFAULT 'text-embedding-3-small',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "issue_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "internal_notes" (
    "id" TEXT NOT NULL,
    "issue_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "internal_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_agent_session_tickets" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "invalidated_at" TIMESTAMP(3),
    "access_generation" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_agent_session_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_agent_access_states" (
    "user_id" TEXT NOT NULL,
    "generation" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feedback_agent_access_states_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "feedback_agent_sidecar_sessions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "access_generation" INTEGER NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_agent_sidecar_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_agent_bridge_nonces" (
    "nonce" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_agent_bridge_nonces_pkey" PRIMARY KEY ("nonce")
);

-- CreateTable
CREATE TABLE "feedback_agent_query_selections" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "query" JSONB NOT NULL,
    "snapshots" JSONB NOT NULL,
    "matched_count" INTEGER NOT NULL,
    "actionable" BOOLEAN NOT NULL DEFAULT false,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_agent_query_selections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_agent_action_proposals" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "approved_by_id" TEXT,
    "action" TEXT NOT NULL,
    "status" "FeedbackAgentProposalStatus" NOT NULL DEFAULT 'pending',
    "payload" JSONB NOT NULL,
    "preview" JSONB NOT NULL,
    "resource_version_snapshot" JSONB NOT NULL,
    "request_hash" TEXT NOT NULL,
    "proposal_hash" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "turn_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "approved_tool_call_hash" TEXT,
    "approved_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "failure_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feedback_agent_action_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_agent_action_executions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "proposal_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" "FeedbackAgentExecutionStatus" NOT NULL DEFAULT 'executing',
    "request_hash" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "turn_id" TEXT NOT NULL,
    "result" JSONB,
    "failure_message" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feedback_agent_action_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_agent_action_execution_items" (
    "id" TEXT NOT NULL,
    "execution_id" TEXT NOT NULL,
    "target_key" TEXT NOT NULL,
    "issue_id" TEXT,
    "status" "FeedbackAgentExecutionItemStatus" NOT NULL DEFAULT 'pending',
    "result" JSONB,
    "failure_message" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feedback_agent_action_execution_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "in_app_enabled" BOOLEAN NOT NULL DEFAULT true,
    "email_enabled" BOOLEAN NOT NULL DEFAULT true,
    "status_changes" BOOLEAN NOT NULL DEFAULT true,
    "new_comments" BOOLEAN NOT NULL DEFAULT true,
    "staff_replies" BOOLEAN NOT NULL DEFAULT true,
    "mentions" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "issue_id" TEXT,
    "comment_id" TEXT,
    "actor_id" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "changelog_entries" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "issue_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "narrative" TEXT NOT NULL,
    "admin_closeout_note" TEXT,
    "category" "ChangelogCategory" NOT NULL,
    "app_id" TEXT NOT NULL,
    "shipped_at" TIMESTAMP(3) NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "model_used" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "changelog_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_settings" (
    "tenant_id" TEXT NOT NULL,
    "openrouter_key" TEXT,
    "openai_key" TEXT,
    "text_model" TEXT,
    "agent_model" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_settings_pkey" PRIMARY KEY ("tenant_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");

-- CreateIndex
CREATE INDEX "users_tenant_id_idx" ON "users"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_tenant_id_email_key" ON "users"("tenant_id", "email");

-- CreateIndex
CREATE UNIQUE INDEX "users_auth_provider_id_key" ON "users"("auth_provider_id");

-- CreateIndex
CREATE UNIQUE INDEX "apps_slug_key" ON "apps"("slug");

-- CreateIndex
CREATE INDEX "team_members_tenant_id_idx" ON "team_members"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_members_tenant_id_name_key" ON "team_members"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "issues_tenant_id_app_id_status_type_idx" ON "issues"("tenant_id", "app_id", "status", "type");

-- CreateIndex
CREATE INDEX "issues_tenant_id_created_at_idx" ON "issues"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "issues_canonical_issue_id_idx" ON "issues"("canonical_issue_id");

-- CreateIndex
CREATE INDEX "issues_assigned_to_member_id_idx" ON "issues"("assigned_to_member_id");

-- CreateIndex
CREATE INDEX "issue_votes_issue_id_idx" ON "issue_votes"("issue_id");

-- CreateIndex
CREATE INDEX "comments_issue_id_idx" ON "comments"("issue_id");

-- CreateIndex
CREATE INDEX "comments_tenant_id_idx" ON "comments"("tenant_id");

-- CreateIndex
CREATE INDEX "comment_votes_comment_id_idx" ON "comment_votes"("comment_id");

-- CreateIndex
CREATE INDEX "attachments_issue_id_idx" ON "attachments"("issue_id");

-- CreateIndex
CREATE INDEX "attachments_comment_id_idx" ON "attachments"("comment_id");

-- CreateIndex
CREATE INDEX "attachments_tenant_id_idx" ON "attachments"("tenant_id");

-- CreateIndex
CREATE INDEX "watchers_issue_id_idx" ON "watchers"("issue_id");

-- CreateIndex
CREATE INDEX "issue_tags_tag_idx" ON "issue_tags"("tag");

-- CreateIndex
CREATE UNIQUE INDEX "issue_tags_issue_id_tag_key" ON "issue_tags"("issue_id", "tag");

-- CreateIndex
CREATE INDEX "issue_events_issue_id_idx" ON "issue_events"("issue_id");

-- CreateIndex
CREATE INDEX "issue_events_tenant_id_created_at_idx" ON "issue_events"("tenant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "issue_embeddings_issue_id_key" ON "issue_embeddings"("issue_id");

-- CreateIndex
CREATE INDEX "internal_notes_issue_id_idx" ON "internal_notes"("issue_id");

-- CreateIndex
CREATE INDEX "internal_notes_tenant_id_idx" ON "internal_notes"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_agent_session_tickets_token_hash_key" ON "feedback_agent_session_tickets"("token_hash");

-- CreateIndex
CREATE INDEX "feedback_agent_session_tickets_tenant_id_expires_at_idx" ON "feedback_agent_session_tickets"("tenant_id", "expires_at");

-- CreateIndex
CREATE INDEX "feedback_agent_session_tickets_user_id_created_at_idx" ON "feedback_agent_session_tickets"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_agent_sidecar_sessions_ticket_id_key" ON "feedback_agent_sidecar_sessions"("ticket_id");

-- CreateIndex
CREATE INDEX "feedback_agent_sidecar_sessions_tenant_id_revoked_at_expire_idx" ON "feedback_agent_sidecar_sessions"("tenant_id", "revoked_at", "expires_at");

-- CreateIndex
CREATE INDEX "feedback_agent_sidecar_sessions_user_id_revoked_at_expires__idx" ON "feedback_agent_sidecar_sessions"("user_id", "revoked_at", "expires_at");

-- CreateIndex
CREATE INDEX "feedback_agent_bridge_nonces_expires_at_idx" ON "feedback_agent_bridge_nonces"("expires_at");

-- CreateIndex
CREATE INDEX "feedback_agent_query_selections_tenant_id_created_by_id_thr_idx" ON "feedback_agent_query_selections"("tenant_id", "created_by_id", "thread_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_agent_action_proposals_idempotency_key_key" ON "feedback_agent_action_proposals"("idempotency_key");

-- CreateIndex
CREATE INDEX "feedback_agent_action_proposals_tenant_id_status_expires_at_idx" ON "feedback_agent_action_proposals"("tenant_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX "feedback_agent_action_proposals_created_by_id_created_at_idx" ON "feedback_agent_action_proposals"("created_by_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_agent_action_executions_proposal_id_key" ON "feedback_agent_action_executions"("proposal_id");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_agent_action_executions_idempotency_key_key" ON "feedback_agent_action_executions"("idempotency_key");

-- CreateIndex
CREATE INDEX "feedback_agent_action_executions_tenant_id_status_created_a_idx" ON "feedback_agent_action_executions"("tenant_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "feedback_agent_action_execution_items_execution_id_status_idx" ON "feedback_agent_action_execution_items"("execution_id", "status");

-- CreateIndex
CREATE INDEX "feedback_agent_action_execution_items_issue_id_idx" ON "feedback_agent_action_execution_items"("issue_id");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_agent_action_execution_items_execution_id_target_k_key" ON "feedback_agent_action_execution_items"("execution_id", "target_key");

-- CreateIndex
CREATE UNIQUE INDEX "notification_preferences_user_id_key" ON "notification_preferences"("user_id");

-- CreateIndex
CREATE INDEX "notification_preferences_tenant_id_idx" ON "notification_preferences"("tenant_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_tenant_id_is_read_idx" ON "notifications"("user_id", "tenant_id", "is_read");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_tenant_id_idx" ON "notifications"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "changelog_entries_issue_id_key" ON "changelog_entries"("issue_id");

-- CreateIndex
CREATE INDEX "changelog_entries_tenant_id_shipped_at_idx" ON "changelog_entries"("tenant_id", "shipped_at");

-- CreateIndex
CREATE INDEX "changelog_entries_tenant_id_category_idx" ON "changelog_entries"("tenant_id", "category");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_app_id_fkey" FOREIGN KEY ("app_id") REFERENCES "apps"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_canonical_issue_id_fkey" FOREIGN KEY ("canonical_issue_id") REFERENCES "issues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issues" ADD CONSTRAINT "issues_assigned_to_member_id_fkey" FOREIGN KEY ("assigned_to_member_id") REFERENCES "team_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_votes" ADD CONSTRAINT "issue_votes_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_votes" ADD CONSTRAINT "issue_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment_votes" ADD CONSTRAINT "comment_votes_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment_votes" ADD CONSTRAINT "comment_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watchers" ADD CONSTRAINT "watchers_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watchers" ADD CONSTRAINT "watchers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_tags" ADD CONSTRAINT "issue_tags_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_events" ADD CONSTRAINT "issue_events_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_events" ADD CONSTRAINT "issue_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_events" ADD CONSTRAINT "issue_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issue_embeddings" ADD CONSTRAINT "issue_embeddings_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_notes" ADD CONSTRAINT "internal_notes_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_notes" ADD CONSTRAINT "internal_notes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_notes" ADD CONSTRAINT "internal_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_session_tickets" ADD CONSTRAINT "feedback_agent_session_tickets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_session_tickets" ADD CONSTRAINT "feedback_agent_session_tickets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_access_states" ADD CONSTRAINT "feedback_agent_access_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_sidecar_sessions" ADD CONSTRAINT "feedback_agent_sidecar_sessions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_sidecar_sessions" ADD CONSTRAINT "feedback_agent_sidecar_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_sidecar_sessions" ADD CONSTRAINT "feedback_agent_sidecar_sessions_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "feedback_agent_session_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_query_selections" ADD CONSTRAINT "feedback_agent_query_selections_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_query_selections" ADD CONSTRAINT "feedback_agent_query_selections_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_action_proposals" ADD CONSTRAINT "feedback_agent_action_proposals_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_action_proposals" ADD CONSTRAINT "feedback_agent_action_proposals_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_action_proposals" ADD CONSTRAINT "feedback_agent_action_proposals_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_action_executions" ADD CONSTRAINT "feedback_agent_action_executions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_action_executions" ADD CONSTRAINT "feedback_agent_action_executions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_action_executions" ADD CONSTRAINT "feedback_agent_action_executions_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "feedback_agent_action_proposals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_agent_action_execution_items" ADD CONSTRAINT "feedback_agent_action_execution_items_execution_id_fkey" FOREIGN KEY ("execution_id") REFERENCES "feedback_agent_action_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "changelog_entries" ADD CONSTRAINT "changelog_entries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "changelog_entries" ADD CONSTRAINT "changelog_entries_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "changelog_entries" ADD CONSTRAINT "changelog_entries_app_id_fkey" FOREIGN KEY ("app_id") REFERENCES "apps"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_settings" ADD CONSTRAINT "ai_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE feedback_agent_query_selections ADD CONSTRAINT feedback_agent_selection_exact CHECK (NOT actionable OR (jsonb_typeof(snapshots) = 'array' AND matched_count BETWEEN 1 AND 200 AND jsonb_array_length(snapshots) = matched_count));

-- A proposal's approved business content and expiration cannot be edited or
-- extended. Only approval/execution lifecycle evidence may change.
CREATE OR REPLACE FUNCTION feedback_agent_guard_proposal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.tenant_id,NEW.created_by_id,NEW.action,NEW.payload,NEW.preview,NEW.resource_version_snapshot,NEW.request_hash,NEW.proposal_hash,NEW.idempotency_key,NEW.thread_id,NEW.run_id,NEW.turn_id,NEW.expires_at)
     IS DISTINCT FROM ROW(OLD.tenant_id,OLD.created_by_id,OLD.action,OLD.payload,OLD.preview,OLD.resource_version_snapshot,OLD.request_hash,OLD.proposal_hash,OLD.idempotency_key,OLD.thread_id,OLD.run_id,OLD.turn_id,OLD.expires_at) THEN
    RAISE EXCEPTION 'Feedback agent proposals are immutable';
  END IF;
  IF OLD.status <> 'pending' AND NEW.status = 'pending' THEN RAISE EXCEPTION 'Feedback agent proposals cannot be replayed'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS feedback_agent_proposal_guard ON feedback_agent_action_proposals;
CREATE TRIGGER feedback_agent_proposal_guard BEFORE UPDATE ON feedback_agent_action_proposals FOR EACH ROW EXECUTE FUNCTION feedback_agent_guard_proposal();

CREATE OR REPLACE FUNCTION feedback_agent_guard_execution() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.completed_at IS NOT NULL AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Completed feedback agent execution evidence is immutable'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS feedback_agent_execution_guard ON feedback_agent_action_executions;
CREATE TRIGGER feedback_agent_execution_guard BEFORE UPDATE ON feedback_agent_action_executions FOR EACH ROW EXECUTE FUNCTION feedback_agent_guard_execution();
DROP TRIGGER IF EXISTS feedback_agent_execution_item_guard ON feedback_agent_action_execution_items;
CREATE TRIGGER feedback_agent_execution_item_guard BEFORE UPDATE ON feedback_agent_action_execution_items FOR EACH ROW EXECUTE FUNCTION feedback_agent_guard_execution();

CREATE FUNCTION feedback_agent_guard_selection() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Saved feedback agent cohorts are immutable'; END $$;
CREATE TRIGGER feedback_agent_selection_guard BEFORE UPDATE ON feedback_agent_query_selections FOR EACH ROW EXECUTE FUNCTION feedback_agent_guard_selection();
COMMIT;
