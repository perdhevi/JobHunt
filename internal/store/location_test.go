package store

import (
	"context"
	"errors"
	"testing"
)

func TestLocationAndPostedRoundTrip(t *testing.T) {
	s, ctx := newStore(t), context.Background()
	res, err := s.Create(ctx, Application{Company: "Kopi", Role: "Engineer", Location: "  Jakarta, Indonesia ", Posted: "2026-11-20"}, CreateStrict)
	if err != nil || !res.Created {
		t.Fatal(err, res.Check.Message)
	}
	a := *res.Application
	if a.Location != "Jakarta, Indonesia" || a.Posted != "2026-11-20" {
		t.Fatalf("got %q %q", a.Location, a.Posted)
	}
	a.Location, a.Posted = "Remote (US only)", ""
	got, err := s.Update(ctx, a, false)
	if err != nil || got.Location != "Remote (US only)" || got.Posted != "" {
		t.Fatalf("update: %v %q %q", err, got.Location, got.Posted)
	}
	got.Posted = "20 Nov"
	if _, err := s.Update(ctx, got, false); !errors.Is(err, ErrInvalid) {
		t.Fatalf("bad posted day: want ErrInvalid, got %v", err)
	}
}

func TestLeadCarriesLocationAndPosted(t *testing.T) {
	s, ctx := newStore(t), context.Background()
	leads := []Lead{
		{UID: "x:1", Source: "x", SourceName: "X", Title: "Go Engineer", Company: "Acme", URL: "https://acme.test/1", Location: "Indonesia", Posted: "2026-11-28", Score: 5},
		{UID: "x:2", Source: "x", SourceName: "X", Title: "Go Engineer", Company: "Beta", URL: "https://beta.test/2", Location: "(not stated)", Posted: "0001-01-01", Score: 5},
	}
	if err := s.SaveLeads(ctx, leads, "2026-12-01"); err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct{ uid, loc, posted string }{{"x:1", "Indonesia", "2026-11-28"}, {"x:2", "", ""}} {
		res, err := s.ActOnLead(ctx, c.uid, LeadAction{Stage: "saved"}, CreateStrict)
		if err != nil || !res.Created {
			t.Fatal(c.uid, err)
		}
		if a := res.Application; a.Location != c.loc || a.Posted != c.posted {
			t.Errorf("%s: got %q %q, want %q %q", c.uid, a.Location, a.Posted, c.loc, c.posted)
		}
	}
}
