-- Investors and funds join free (client meeting, 11 Dec 2026): they bring the capital, so only the
-- companies that join to seek investment pay the membership. Investors still pass the full KYC checks.
ALTER TABLE kyc_applications DROP CONSTRAINT IF EXISTS kyc_applications_membership_track_check;
ALTER TABLE kyc_applications ADD CONSTRAINT kyc_applications_membership_track_check
  CHECK (membership_track IN ('MEMBER', 'EXISTING_PARTNER', 'INVESTOR'));
