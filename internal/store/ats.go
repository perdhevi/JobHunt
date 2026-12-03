package store

import (
	"net/url"
	"strings"
)

// atsHosts are applicant-tracking portals. You apply through a form and get no
// recruiter address back, so there is nobody to send a follow-up to.
var atsHosts = []string{
	"ashbyhq.com",
	"greenhouse.io",
	"lever.co",
	"workable.com",
	"smartrecruiters.com",
	"myworkdayjobs.com",
	"bamboohr.com",
	"recruitee.com",
	"teamtailor.com",
	"breezy.hr",
	"applytojob.com",
	"jobvite.com",
	"icims.com",
	"personio.com",
	"personio.de",
	"rippling-ats.com",
}

// IsATS reports whether a job link points at an applicant-tracking portal.
func IsATS(raw string) bool {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return false
	}
	if !strings.Contains(raw, "://") {
		raw = "https://" + raw
	}
	u, err := url.Parse(raw)
	if err != nil {
		return false
	}
	host := strings.ToLower(u.Hostname())
	for _, h := range atsHosts {
		if host == h || strings.HasSuffix(host, "."+h) {
			return true
		}
	}
	return false
}

// skipNudge is true when the "no reply after NudgeDays" reminder has no one to
// go to: the application went through an ATS and no contact is recorded.
// A next step with a date still comes due as usual.
func skipNudge(a *Application) bool {
	return IsATS(a.URL) && strings.TrimSpace(a.Contact) == ""
}
