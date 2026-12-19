-- AD-01 · Set up the syllabus tree
--
-- 1. The 62 topics of the NIE A/L Physics syllabus (2017, in force for the 2026 exam), under
--    the 11 units seeded by ST-08. A topic is a competency level of the syllabus: unit 2,
--    topic 3 is "2.3" in the syllabus book. Tamil and Sinhala names were taken from the two
--    official syllabus books (converted from their legacy fonts to Unicode) and checked by
--    the product owner (review sheet, 2026-12-19). English is for admins.
--    Existing rows are never overwritten: admins correct names later with an update.
-- 2. Units and topics are never deleted. Questions and attempts point at them, and a topic
--    that leaves the syllabus is marked in_syllabus = false instead, so old questions keep
--    their tag. A trigger refuses deletes, also for the service role (ADR-0034).

insert into public.topics (unit_id, position, names)
select u.id, t.position, jsonb_build_object('en', t.en, 'ta', t.ta, 'si', t.si)
from public.subjects s
join public.units u on u.subject_id = s.id
join (values
  ( 1,  1, 'Physics and the scientific method', 'பௌதிகவியலும் விஞ்ஞான முறையும்', 'භෞතික විද්‍යාව හැඳින්වීම'),
  ( 1,  2, 'Physical quantities and units', 'பௌதிகக் கணியங்களும் அலகுகளும்', 'භෞතික රාශි සහ ඒකක'),
  ( 1,  3, 'Dimensions', 'பரிமாணங்கள்', 'මාන'),
  ( 1,  4, 'Measuring instruments and errors', 'அளவீட்டு உபகரணங்களும் வழுக்களும்', 'මිනුම් උපකරණ සහ දෝෂ'),
  ( 1,  5, 'Scalars and vectors', 'எண்ணிகளும் காவிகளும்', 'අදිශ සහ දෛශික රාශි'),
  ( 2,  1, 'Kinematics', 'இயக்கத்தியல்', 'ප්‍රගති විද්‍යාව'),
  ( 2,  2, 'Resultant of forces and moments', 'விசைகளின் விளையுளும் விசைத்திருப்பமும்', 'බල සම්ප්‍රයුක්තය සහ ඝූර්ණය'),
  ( 2,  3, 'Newton''s laws of motion and momentum', 'நியூட்டனின் இயக்க விதிகளும் உந்தமும்', 'නිව්ටන්ගේ චලිත නියම සහ ගම්‍යතාව'),
  ( 2,  4, 'Equilibrium of forces', 'சமநிலை', 'සමතුලිතතාව'),
  ( 2,  5, 'Work, energy and power', 'வேலை, சக்தி மற்றும் வலு', 'කාර්යය, ශක්තිය සහ ජවය'),
  ( 2,  6, 'Rotational and circular motion', 'சுழற்சி இயக்கமும் வட்ட இயக்கமும்', 'භ්‍රමණ චලිතය සහ වෘත්ත චලිතය'),
  ( 2,  7, 'Hydrostatics', 'நீர்நிலையியல்', 'ද්‍රවස්ථිති විද්‍යාව'),
  ( 2,  8, 'Fluid dynamics', 'பாயி இயக்கவியல்', 'තරල ගති විද්‍යාව'),
  ( 3,  1, 'Oscillations and simple harmonic motion', 'அலைவுகளும் எளிய இசை இயக்கமும்', 'සරල අනුවර්තී චලිතය'),
  ( 3,  2, 'Mechanical waves', 'பொறிமுறை அலைகள்', 'යාන්ත්‍රික තරංග'),
  ( 3,  3, 'Properties of waves', 'அலைகளின் இயல்புகள்', 'තරංගවල ගුණ'),
  ( 3,  4, 'Standing waves in strings and rods', 'இழைகளிலும் கோல்களிலும் நிலையான அலைகள்', 'තන්තු සහ දඬුවල ස්ථාවර තරංග'),
  ( 3,  5, 'Sound waves in air columns', 'வளி நிரல்களில் ஒலி அலைகள்', 'වාතයේ ධ්වනි තරංග'),
  ( 3,  6, 'Doppler effect', 'டொப்ளர் விளைவு', 'ඩොප්ලර් ආචරණය'),
  ( 3,  7, 'Properties of sound', 'ஒலியின் இயல்புகள்', 'ධ්වනියේ ස්වභාවය'),
  ( 3,  8, 'Electromagnetic waves', 'மின்காந்த அலைகள்', 'විද්‍යුත් චුම්බක තරංග'),
  ( 3,  9, 'Refraction of light', 'ஒளி முறிவு', 'ආලෝකයේ වර්තනය'),
  ( 3, 10, 'The human eye and lenses', 'மனிதக் கண்ணும் வில்லைகளும்', 'මිනිස් ඇස සහ කාච'),
  ( 3, 11, 'Optical instruments', 'ஒளியியற் கருவிகள்', 'ප්‍රකාශ උපකරණ'),
  ( 4,  1, 'Temperature and thermometers', 'வெப்பநிலை', 'උෂ්ණත්වය'),
  ( 4,  2, 'Thermal expansion', 'வெப்பவிரிவு', 'තාප ප්‍රසාරණය'),
  ( 4,  3, 'Gas laws', 'வாயு விதிகள்', 'වායු නියම'),
  ( 4,  4, 'Kinetic theory of gases', 'வாயுக்களின் இயக்கப்பாட்டுக் கொள்கை', 'වායු පිළිබඳ චාලක වාදය'),
  ( 4,  5, 'Heat capacity and heat exchange', 'வெப்பப் பரிமாற்றம்', 'තාප ධාරිතාව'),
  ( 4,  6, 'Change of state', 'நிலைமாற்றம்', 'අවස්ථා විපර්යාස'),
  ( 4,  7, 'Vapour and humidity', 'ஆவியும் ஈரப்பதனியலும்', 'වාෂ්ප සහ ආර්ද්‍රතාව'),
  ( 4,  8, 'Thermodynamics', 'வெப்பவியக்கவியல்', 'තාපගති විද්‍යාව'),
  ( 4,  9, 'Heat transfer', 'வெப்ப இடமாற்றுகை', 'තාප සංක්‍රාමණය'),
  ( 5,  1, 'Gravitational field', 'ஈர்ப்பு விசைப் புலம்', 'ගුරුත්වාකර්ෂණ ක්ෂේත්‍රය'),
  ( 5,  2, 'Earth''s gravitational field and satellites', 'புவி ஈர்ப்புப் புலம்', 'පෘථිවි ගුරුත්වාකර්ෂණ ක්ෂේත්‍රය'),
  ( 6,  1, 'Electrostatic force and field', 'நிலைமின் விசையும் மின்புலமும்', 'ස්ථිති විද්‍යුත් බලය සහ ක්ෂේත්‍රය'),
  ( 6,  2, 'Electric flux and Gauss''s theorem', 'மின்பாயமும் கவுசின் தேற்றமும்', 'විද්‍යුත් ස්‍රාවය සහ ගවුස් නියමය'),
  ( 6,  3, 'Electric potential', 'மின் அழுத்தம்', 'විද්‍යුත් විභවය'),
  ( 6,  4, 'Capacitance and capacitors', 'கொள்ளளவும் கொள்ளளவிகளும்', 'විද්‍යුත් ධාරණාව සහ ධාරිත්‍රක'),
  ( 7,  1, 'Magnetic force', 'காந்த விசை', 'චුම්බක බලය'),
  ( 7,  2, 'Magnetic field of currents', 'காந்தப்புலச் செறிவு', 'ධාරාවක චුම්බක ක්ෂේත්‍රය'),
  ( 7,  3, 'Torque on a current loop', 'மின்னோட்டத் தடத்தில் முறுக்கம்', 'ධාරා පුඩුවක ව්‍යාවර්තය'),
  ( 8,  1, 'Basic concepts of current electricity', 'ஓட்ட மின்னியலின் அடிப்படை எண்ணக்கருக்கள்', 'ධාරා විද්‍යුතයේ මූලික සංකල්ප'),
  ( 8,  2, 'Electrical energy and power', 'மின் சக்தியும் வலுவும்', 'විද්‍යුත් ශක්තිය සහ ජවය'),
  ( 8,  3, 'Electromotive force', 'மின் இயக்க விசை', 'විද්‍යුත් ගාමක බලය'),
  ( 8,  4, 'Electric circuits and Kirchhoff''s laws', 'மின்சுற்றுக்களும் கிர்க்கோப்பின் விதிகளும்', 'විද්‍යුත් පරිපථ සහ කර්චොෆ් නියම'),
  ( 8,  5, 'Meters, Wheatstone bridge and potentiometer', 'மானிகள், வீற்ஸ்ரன் பாலம், அழுத்தமானி', 'මීටර, විට්ස්ටන් සේතුව සහ විභවමානය'),
  ( 8,  6, 'Electromagnetic induction', 'மின்காந்தத் தூண்டல்', 'විද්‍යුත් චුම්බක ප්‍රේරණය'),
  ( 9,  1, 'Semiconductors and diodes', 'குறைகடத்திகளும் இருவாயிகளும்', 'අර්ධ සන්නායක සහ ඩයෝඩ'),
  ( 9,  2, 'Transistors', 'திரான்சிற்றர்கள்', 'ට්‍රාන්සිස්ටර'),
  ( 9,  3, 'Operational amplifiers', 'செயற்பாட்டு விரியலாக்கிகள்', 'කාරකාත්මක වර්ධක'),
  ( 9,  4, 'Digital electronics and logic gates', 'தர்க்கப் படலைகள்', 'සංඛ්‍යාංක ඉලෙක්ට්‍රොනික විද්‍යාව'),
  (10,  1, 'Elasticity of solids', 'திண்மங்களின் மீள்தன்மை', 'ඝනවල ප්‍රත්‍යාස්ථතාව'),
  (10,  2, 'Viscosity', 'பிசுக்குமை', 'දුස්ස්‍රාවිතාව'),
  (10,  3, 'Surface tension', 'மேற்பரப்பு இழுவை', 'පෘෂ්ඨික ආතතිය'),
  (11,  1, 'Black-body radiation and quantum theory', 'கரும்பொருள் கதிர்ப்பு', 'කෘෂ්ණ වස්තු විකිරණය'),
  (11,  2, 'Photoelectric effect', 'ஒளிமின் விளைவு', 'ප්‍රකාශ විද්‍යුත් ආචරණය'),
  (11,  3, 'Wave nature of matter', 'சடத்தின் அலை இயல்புகள்', 'පදාර්ථයේ තරංගමය ස්වභාවය'),
  (11,  4, 'X-rays', 'X கதிர்கள்', 'X-කිරණ'),
  (11,  5, 'Radioactivity', 'கதிர்த்தொழிற்பாடு', 'විකිරණශීලිතාව'),
  (11,  6, 'Nucleus and nuclear energy', 'அணுக்கருவும் கருச்சக்தியும்', 'න්‍යෂ්ටිය සහ න්‍යෂ්ටික ශක්තිය'),
  (11,  7, 'Particle physics', 'துணிக்கை பௌதிகவியல்', 'අංශු භෞතික විද්‍යාව')
) as t(unit_position, position, en, ta, si) on t.unit_position = u.position
where s.slug = 'physics'
on conflict (unit_id, position) do nothing;

create or replace function private.refuse_syllabus_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'mark_out_of_syllabus'
    using hint = 'Set in_syllabus = false instead of deleting.';
end;
$$;
revoke all on function private.refuse_syllabus_delete() from public, anon, authenticated;

create trigger units_never_deleted
  before delete on public.units
  for each row execute function private.refuse_syllabus_delete();

create trigger topics_never_deleted
  before delete on public.topics
  for each row execute function private.refuse_syllabus_delete();
