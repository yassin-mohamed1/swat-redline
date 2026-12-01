-- Expand the independent city-role catalog for the new REDLINE departments.
-- Legacy S.W.A.T. keys remain valid so existing season-one identity cards keep working.
ALTER TABLE public.staff_member_identities
  DROP CONSTRAINT IF EXISTS staff_member_identities_city_rank_check;

ALTER TABLE public.staff_member_identities
  ADD CONSTRAINT staff_member_identities_city_rank_check CHECK (
    city_rank IS NULL OR city_rank = ANY (ARRAY[
      'swat_commander',
      'deputy_swat_commander',
      'swat_team_leader',
      'swat_supervisor',
      'swat_operator',
      'darakki_motamaren',
      'arif',
      'raqib',
      'moawen',
      'moawen_awwal',
      'moahal',
      'moahal_awwal',
      'mollazem',
      'mollazem_awwal',
      'naqib',
      'raed',
      'moqaddam',
      'aqid',
      'amid',
      'liwa',
      'naeb_wazir',
      'wazir',
      'swat_deputy_commander',
      'hakem'
    ]::text[])
  );

COMMENT ON COLUMN public.staff_member_identities.city_rank IS
  'Independent City Role key from the REDLINE department catalog; separate from the member Discord roles and portal permissions.';

NOTIFY pgrst, 'reload schema';
