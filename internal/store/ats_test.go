package store

import (
	"strings"
	"testing"
	"time"
)

func TestIsATS(t *testing.T) {
	for _, c := range []struct {
		url  string
		want bool
	}{
		{"https://jobs.ashbyhq.com/factory/a70c/application", true},
		{"jobs.ashbyhq.com/factory/a70c", true},
		{"https://boards.greenhouse.io/acme/jobs/1", true},
		{"https://job-boards.greenhouse.io/acme/jobs/1", true},
		{"https://jobs.lever.co/tasman/123", true},
		{"https://acme.wd5.myworkdayjobs.com/en-US/careers/job/1", true},
		{"https://apply.workable.com/acme/j/ABC/", true},
		{"https://www.linkedin.com/jobs/view/1234567", false},
		{"https://www.upwork.com/jobs/~01abcdefabcdef", false},
		{"https://notashbyhq.com/job", false},
		{"", false},
	} {
		if got := IsATS(c.url); got != c.want {
			t.Errorf("IsATS(%q) = %v, want %v", c.url, got, c.want)
		}
	}
}

func TestDueSkipsNudgeForATS(t *testing.T) {
	old := time.Now().AddDate(0, 0, -(NudgeDays + 3)).Format("2006-01-02")
	ats := "https://jobs.ashbyhq.com/factory/a70c"
	board := "https://www.linkedin.com/jobs/view/1234567"

	for _, c := range []struct {
		name string
		app  Application
		want string // substring of Due, "" for none
	}{
		{"ATS, no contact: no nudge", Application{Stage: "applied", Applied: old, URL: ats}, ""},
		{"ATS with a contact: nudge", Application{Stage: "applied", Applied: old, URL: ats, Contact: "jane@acme.com"}, "since applying"},
		{"job board: nudge", Application{Stage: "applied", Applied: old, URL: board}, "since applying"},
		{"ATS with a dated next step: still due", Application{Stage: "applied", Applied: old, URL: ats, NextDate: old, NextStep: "Check portal"}, "Overdue"},
	} {
		a := c.app
		a.derive()
		if c.want == "" && a.Due != "" {
			t.Errorf("%s: Due = %q, want none", c.name, a.Due)
		}
		if c.want != "" && !strings.Contains(a.Due, c.want) {
			t.Errorf("%s: Due = %q, want it to contain %q", c.name, a.Due, c.want)
		}
	}
}
