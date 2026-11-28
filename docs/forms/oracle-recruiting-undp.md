# Form map — Oracle Recruiting Cloud (UNDP Careers)

Source: application page 1 saved by Betel, 2026-11-28
(`estm.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/38220/apply/section/1`).
Oracle Recruiting Cloud is also used by other organisations, so this adapter is reusable.

Sections: Import your profile · Personal Info · Contact · Additional Personal Information · Address ·
Nationality & Permanent Residence · Job Application Questions · Experience · Work and Education
History · More About You · Supporting Documents · Licenses and Certificates · Languages · Skills ·
E-Signature.

| Form field (name / label) | Source | Rule |
|---|---|---|
| firstName, lastName, middleNames, title | profile legal_first_name / legal_last_name / middle_name / salutation | fill |
| email, phoneNumber | profile email / phone | fill |
| ORA_GENDER, ORA_MARITAL_STATUS | profile gender / marital_status | sensitive: only if answered |
| ORA_DATE_OF_BIRTH (month/day/year) | profile date_of_birth | fill |
| country, addressLine1-3, city, region2, postalCode | profile address fields | fill (country is a combobox → check) |
| Nationality section (Add …) | profile nationality | v2 (dialog) |
| oda-work-summary | CV summary | fill |
| UN Index Number | profile un_index_number, or "N/A" if not UN staff | fill |
| Relevant experience in years | profile years_experience | fill |
| Highest education level | profile highest_education | fill (select) |
| Professional societies / memberships | CV section "memberships" | fill |
| Publications / special recognition | CV sections "publications", "awards" | fill |
| Conflict of interest (7), disciplinary measures, work permit | saved answers | legal: never guessed; ask once, then reuse |
| "I certify that I have filled in…" checkbox | — | never automatic |
| Job-specific Yes/No screening (degree, years, skills, languages) | saved answers (AI suggestion in M5c) | ask; never auto-"Yes" |
| Work & Education History, Languages, Licenses, Skills (Add dialogs) | CV | v2 (dialog automation) |
| E-Signature fullName | — | never automatic: applicant types it |
