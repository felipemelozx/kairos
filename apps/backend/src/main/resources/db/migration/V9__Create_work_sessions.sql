CREATE TABLE work_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    started_at TIMESTAMP WITH TIME ZONE NOT NULL,
    ended_at TIMESTAMP WITH TIME ZONE NOT NULL,
    duration_minutes INTEGER NOT NULL,
    project_id UUID REFERENCES projects(id),
    time_block_id UUID REFERENCES time_blocks(id),
    notes VARCHAR(1000),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_work_sessions_time CHECK (ended_at >= started_at),
    CONSTRAINT chk_work_sessions_duration CHECK (duration_minutes >= 0)
);

CREATE INDEX idx_work_sessions_user_time ON work_sessions(user_id, started_at, ended_at);
CREATE INDEX idx_work_sessions_project ON work_sessions(project_id);
CREATE INDEX idx_work_sessions_time_block ON work_sessions(time_block_id);
