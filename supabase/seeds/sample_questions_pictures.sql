-- SAMPLE PICTURE QUESTIONS — local, CI and STAGING only. NEVER apply to production.
--
-- AD-03: past-paper questions can have a diagram and picture options (graphs, circuits).
-- These two sample questions, in Tamil and Sinhala, let that be tried before real questions
-- are reviewed: Waves and oscillations (unit 3), level 3 only, so the other sample checks
-- (levels 1 and 2, "no level 3 questions yet" in Mechanics) are untouched.
--   - a wave diagram: what is the wavelength? (text options)
--   - which x–t graph is simple harmonic motion? (five picture options)
-- The pictures are in seeds/question-images/<question id>/, uploaded to the
-- "question-images" bucket by CI and the staging release.
-- Re-running is safe: fixed ids, nothing changes once written.

insert into public.questions (id, subject_id, unit_id, topic_id, locale_code, difficulty, source)
select x.id::uuid, u.subject_id, u.id, t.id, x.loc, 3, 'ai_variant'
from (values
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a01', 'ta', 2),
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a02', 'si', 2),
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a03', 'ta', 1),
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a04', 'si', 1)
) as x(id, loc, topic)
join public.subjects s on s.slug = 'physics'
join public.units u on u.subject_id = s.id and u.position = 3
join public.topics t on t.unit_id = u.id and t.position = x.topic
on conflict (id) do nothing;

insert into public.question_versions (id, question_id, version, stem, options, diagram_path)
values
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a11', '5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a01', 1,
   '[மாதிரி] உருவில் காட்டப்பட்டுள்ள அலையின் அலைநீளம் யாது?',
   '["0.5 m", "1 m", "2 m", "4 m", "8 m"]',
   '5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a01/diagram.png'),
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a12', '5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a02', 1,
   '[නියැදි] රූපයේ දැක්වෙන තරංගයේ තරංග ආයාමය කොපමණද?',
   '["0.5 m", "1 m", "2 m", "4 m", "8 m"]',
   '5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a02/diagram.png'),
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a13', '5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a03', 1,
   '[மாதிரி] எளிய இசை இயக்கத்தில் உள்ள ஒரு துணிக்கையின் இடப்பெயர்ச்சி (x) – நேரம் (t) வரைபு எது?',
   '[{"image": "5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a03/option-1.png"},
     {"image": "5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a03/option-2.png"},
     {"image": "5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a03/option-3.png"},
     {"image": "5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a03/option-4.png"},
     {"image": "5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a03/option-5.png"}]',
   null),
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a14', '5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a04', 1,
   '[නියැදි] සරල අනුවර්තී චලිතයේ යෙදෙන අංශුවක විස්ථාපනය (x) – කාලය (t) ප්‍රස්තාරය කුමක්ද?',
   '[{"image": "5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a04/option-1.png"},
     {"image": "5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a04/option-2.png"},
     {"image": "5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a04/option-3.png"},
     {"image": "5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a04/option-4.png"},
     {"image": "5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a04/option-5.png"}]',
   null)
on conflict (id) do nothing;

insert into public.question_keys (version_id, correct_option, explanation)
values
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a11', 3,
   '{"theory": "அலைநீளம் என்பது அடுத்தடுத்த இரு முகடுகளுக்கு இடையிலான தூரம்.", "formula": "λ = தூரம் / அலைகளின் எண்ணிக்கை", "steps": ["4 m தூரத்தில் 2 முழு அலைகள் உள்ளன.", "λ = 4 / 2 = 2 m"]}'),
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a12', 3,
   '{"theory": "තරංග ආයාමය යනු අනුයාත ශීර්ෂ දෙකක් අතර දුරයි.", "formula": "λ = දුර / තරංග ගණන", "steps": ["4 m දුරක පූර්ණ තරංග 2ක් ඇත.", "λ = 4 / 2 = 2 m"]}'),
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a13', 2,
   '{"theory": "எளிய இசை இயக்கத்தில் இடப்பெயர்ச்சி நேரத்துடன் சைன் வடிவில் மாறுகிறது.", "formula": "x = A sin ωt", "steps": ["x நேரத்துடன் மீண்டும் மீண்டும் மேலும் கீழும் மாறுகிறது.", "எனவே சைன் வடிவ வரைபு (2)."]}'),
  ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a14', 2,
   '{"theory": "සරල අනුවර්තී චලිතයේ විස්ථාපනය කාලය සමඟ සයින් ආකාරයෙන් වෙනස් වේ.", "formula": "x = A sin ωt", "steps": ["x කාලය සමඟ නැවත නැවත ඉහළ පහළ වෙනස් වේ.", "එබැවින් සයින් හැඩැති ප්‍රස්තාරය (2)."]}')
on conflict (version_id) do nothing;

update public.questions q
set status = 'live', live_version_id = v.id
from public.question_versions v
where v.question_id = q.id and v.version = 1
  and q.id in ('5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a01', '5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a02',
               '5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a03', '5a3e0d6e-0c1a-4f3b-9a51-6d1f0b7e2a04')
  and q.live_version_id is null;
