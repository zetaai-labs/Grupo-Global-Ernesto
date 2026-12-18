-- Africa corridor (client meeting, 8 Dec 2026: "Emiratos, Estados Unidos, Latinoamérica, Canadá, África,
-- Sudáfrica"). Morocco keeps its own corridor; the rest of Africa, including South Africa, joins here.
INSERT INTO regions (code, name) VALUES ('AFRICA', 'Africa') ON CONFLICT (code) DO NOTHING;
