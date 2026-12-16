package com.felipemelozx.kairos.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "checklist_items", indexes = {
    @Index(name = "idx_checklist_items_time_block", columnList = "time_block_id")
})
public class ChecklistItem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "time_block_id", nullable = false)
    private UUID timeBlockId;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(nullable = false)
    private boolean done;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public ChecklistItem() {
        // Required by JPA/Hibernate
    }

    public ChecklistItem(UUID id, UUID timeBlockId, String title, boolean done, Instant createdAt) {
        this.id = id;
        this.timeBlockId = timeBlockId;
        this.title = title;
        this.done = done;
        this.createdAt = createdAt;
    }

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public UUID getTimeBlockId() {
        return timeBlockId;
    }

    public void setTimeBlockId(UUID timeBlockId) {
        this.timeBlockId = timeBlockId;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public boolean isDone() {
        return done;
    }

    public void setDone(boolean done) {
        this.done = done;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }
}
