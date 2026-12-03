package store

import (
	"context"
	"testing"
)

func TestDormantStopsComingDueAndCanMoveBack(t *testing.T) {
	s, ctx := newStore(t), context.Background()
	res, err := s.Create(ctx, Application{Company: "Acme", Role: "SRE", Stage: "applied",
		Applied: "2026-01-05", NextStep: "Follow up", NextDate: "2026-01-12"}, CreateStrict)
	if err != nil {
		t.Fatal(err)
	}
	a := *res.Application
	if a.Due == "" {
		t.Fatalf("overdue next step should be due before going dormant: %+v", a)
	}

	a, err = s.Patch(ctx, a.ID, func(a *Application) error { a.Stage = "dormant"; return nil })
	if err != nil {
		t.Fatal(err)
	}
	if a.Due != "" || !a.Sent || a.Replied || a.NextStep != "Follow up" || a.NextDate != "2026-01-12" || a.Applied != "2026-01-05" {
		t.Errorf("dormant record: %+v", a)
	}
	if sum := Summarize([]Application{a}); sum.ByStage["dormant"] != 1 || sum.InFlight != 0 || sum.FollowUpsDue != 0 || sum.Sent != 1 {
		t.Errorf("summary: %+v", sum)
	}

	// The company wrote back: it moves out again with its next step intact.
	a, err = s.Patch(ctx, a.ID, func(a *Application) error { a.Stage = "screening"; return nil })
	if err != nil || a.Stage != "screening" || a.NextStep != "Follow up" || a.Due == "" {
		t.Errorf("revived: %+v %v", a, err)
	}
}
