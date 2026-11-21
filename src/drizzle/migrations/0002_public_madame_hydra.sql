CREATE INDEX "job_info_userId_index" ON "job_info" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "interviews_jobInfoId_index" ON "interviews" USING btree ("jobInfoId");--> statement-breakpoint
CREATE INDEX "questions_jobInfoId_score_index" ON "questions" USING btree ("jobInfoId","score");--> statement-breakpoint
CREATE INDEX "practice_sessions_userId_status_completedAt_index" ON "practice_sessions" USING btree ("userId","status","completedAt");