-- CHM-SFD-TEST data export
-- Only populated CHM application table in inspected branch.
-- Source branch: chm-sfd-test-dev (br-square-cherry-bchi22jm)
BEGIN;
INSERT INTO public.chm_branches (branch_id, branch_name, is_active, created_at) VALUES
(1, 'فرع تعز', true, '2026-11-29T03:17:59.233Z'),
(2, 'فرع عدن', true, '2026-11-29T03:17:59.233Z'),
(3, 'فرع حضرموت', true, '2026-11-29T03:17:59.233Z'),
(4, 'مكتب مأرب', true, '2026-11-29T03:17:59.233Z'),
(5, 'فرع صنعاء', true, '2026-11-29T03:17:59.233Z'),
(6, 'فرع عمران', true, '2026-11-29T03:17:59.233Z'),
(7, 'فرع حجة', true, '2026-11-29T03:17:59.233Z'),
(8, 'فرع الحديدة', true, '2026-11-29T03:17:59.233Z'),
(9, 'فرع إب', true, '2026-11-29T03:17:59.233Z'),
(10, 'فرع ذمار', true, '2026-11-29T03:17:59.233Z')
ON CONFLICT (branch_id) DO NOTHING;
COMMIT;
