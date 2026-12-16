ALTER TABLE public.hunter_check_confirmations
  DROP CONSTRAINT IF EXISTS hunter_check_confirmations_check_key_check;

ALTER TABLE public.hunter_check_confirmations
  ADD CONSTRAINT hunter_check_confirmations_check_key_check
  CHECK (check_key IN (
    'company_identity', 'company_footprint', 'company_background', 'preliminary_opportunity',
    'naturgy_history', 'local_kam', 'initial_contacts', 'bilateral_contact',
    'first_activity', 'first_meeting', 'pull_teams_first', 'business_model',
    'sales_network', 'execution_capacity', 'sales_delivery', 'business_kpis',
    'energy_activity', 'current_terms', 'incompatibilities', 'mutual_fit',
    'supported_potential', 'mutual_contribution', 'decision_makers', 'stakeholders',
    'viability_risks', 'next_steps', 'final_model', 'commercial_terms',
    'negotiated_volume', 'commitments', 'validated_business_case', 'economic_report',
    'office_visit', 'agreement_deciders', 'critical_risks', 'complementary_business',
    'additional_contacts', 'commercial_agreement', 'onboarding_decision'
  ));
