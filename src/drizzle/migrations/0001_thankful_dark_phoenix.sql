CREATE TYPE "public"."question_bank_items_domain" AS ENUM('dsa', 'algorithms', 'os', 'dbms', 'networks', 'oop', 'hr');--> statement-breakpoint
CREATE TYPE "public"."question_bank_items_type" AS ENUM('technical', 'hr');--> statement-breakpoint
CREATE TYPE "public"."practice_sessions_status" AS ENUM('in_progress', 'completed', 'abandoned');--> statement-breakpoint
CREATE TYPE "public"."session_attempts_evaluation_status" AS ENUM('pending', 'evaluated', 'failed');--> statement-breakpoint
CREATE TABLE "question_bank_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"domain" "question_bank_items_domain" NOT NULL,
	"type" "question_bank_items_type" NOT NULL,
	"difficulty" "questions_question_difficulty" NOT NULL,
	"subtopic" varchar NOT NULL,
	"text" text NOT NULL,
	"modelAnswer" text NOT NULL,
	"keywords" text[] DEFAULT '{}' NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdBy" varchar,
	"seedKey" varchar,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_bank_items_seedKey_unique" UNIQUE("seedKey")
);
--> statement-breakpoint
CREATE TABLE "practice_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" varchar NOT NULL,
	"domains" "question_bank_items_domain"[] DEFAULT '{}' NOT NULL,
	"difficulty" "questions_question_difficulty",
	"questionCount" integer NOT NULL,
	"secondsPerQuestion" integer NOT NULL,
	"status" "practice_sessions_status" DEFAULT 'in_progress' NOT NULL,
	"startedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"completedAt" timestamp with time zone,
	"overallScore" real,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sessionId" uuid NOT NULL,
	"bankQuestionId" uuid NOT NULL,
	"orderIndex" integer NOT NULL,
	"presentedAt" timestamp with time zone,
	"submittedAt" timestamp with time zone,
	"answerText" text,
	"timeTakenSeconds" integer,
	"timedOut" boolean DEFAULT false NOT NULL,
	"keywordScore" real,
	"semanticScore" real,
	"llmScore" real,
	"finalScore" real,
	"matchedKeywords" text[] DEFAULT '{}' NOT NULL,
	"missedKeywords" text[] DEFAULT '{}' NOT NULL,
	"feedback" text,
	"evaluationStatus" "session_attempts_evaluation_status" DEFAULT 'pending' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_attempts_sessionId_orderIndex_unique" UNIQUE("sessionId","orderIndex"),
	CONSTRAINT "session_attempts_sessionId_bankQuestionId_unique" UNIQUE("sessionId","bankQuestionId")
);
--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "answer" text;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "feedback" text;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "score" real;--> statement-breakpoint
ALTER TABLE "question_bank_items" ADD CONSTRAINT "question_bank_items_createdBy_users_id_fk" FOREIGN KEY ("createdBy") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_sessions" ADD CONSTRAINT "practice_sessions_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_attempts" ADD CONSTRAINT "session_attempts_sessionId_practice_sessions_id_fk" FOREIGN KEY ("sessionId") REFERENCES "public"."practice_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_attempts" ADD CONSTRAINT "session_attempts_bankQuestionId_question_bank_items_id_fk" FOREIGN KEY ("bankQuestionId") REFERENCES "public"."question_bank_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "question_bank_items_domain_difficulty_isActive_index" ON "question_bank_items" USING btree ("domain","difficulty","isActive");--> statement-breakpoint
CREATE INDEX "practice_sessions_userId_startedAt_index" ON "practice_sessions" USING btree ("userId","startedAt");--> statement-breakpoint
CREATE INDEX "practice_sessions_userId_status_index" ON "practice_sessions" USING btree ("userId","status");