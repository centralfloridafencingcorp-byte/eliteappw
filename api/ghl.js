import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  "https://qcoejvbfafnbnreaotsf.supabase.co",
  "sb_publishable_nlaUoy0vuUlKyNW9vJI09g_lwnQKPhn"
);

export default async function handler(req, res) {
  // Allow CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const body = req.body;
    console.log('GHL webhook received:', JSON.stringify(body));

    // GHL sends different field names depending on setup
    // Extract what we need
    const stage = body.pipeline_stage || body.stage || body.opportunity_stage || '';
    const contactName = body.contact_name || body.full_name || body.name || '';
    const firstName = body.first_name || '';
    const lastName = body.last_name || '';
    const clientName = contactName || `${firstName} ${lastName}`.trim() || 'Unknown';
    const phone = body.phone || body.contact_phone || '';
    const email = body.email || body.contact_email || '';
    const address = body.address || body.contact_address || '';
    const contractAmount = body.opportunity_value || body.monetary_value || body.value || '';
    const opportunityId = body.opportunity_id || body.id || '';
    const installDate = body.close_date || body.appointment_date || '';
    const leadSource = body.source || body.lead_source || '';

    // Map GHL lead source to our app format
    const sourceMap = {
      'thumbtack': 'thumbtack',
      'google': 'google',
      'google ads': 'google_ads',
      'referral': 'referral',
      'repeat': 'repeat',
      'door hanger': 'door_hanger',
      'facebook': 'social',
      'instagram': 'social',
    };
    const mappedSource = sourceMap[leadSource?.toLowerCase()] || 'other';

    // Load current data from Supabase
    const { data: existing } = await supabase
      .from('app_data')
      .select('payload')
      .eq('id', 'main')
      .single();

    const payload = existing?.payload || { jobs: [], txs: [], bankBalance: '', expectedIn: '', suppliersOwed: '' };
    const jobs = payload.jobs || [];

    const stageNorm = stage.toLowerCase();

    if (stageNorm.includes('deposit paid') || stageNorm.includes('deposit_paid')) {
      // Check if job already exists for this opportunity
      const existingJobIdx = jobs.findIndex(j => j.ghlOpportunityId === opportunityId);

      if (existingJobIdx >= 0) {
        // Update existing job
        jobs[existingJobIdx] = {
          ...jobs[existingJobIdx],
          depositReceived: true,
          contractAmount: contractAmount || jobs[existingJobIdx].contractAmount,
        };
      } else {
        // Create new job
        const newJob = {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2),
          ghlOpportunityId: opportunityId,
          name: clientName,
          client: clientName,
          phone,
          email,
          address,
          leadSource: mappedSource,
          fenceType: 'white_pvc', // default, can be updated manually
          contractAmount: contractAmount?.toString() || '',
          commissionRate: 10,
          installDate: '',
          leadTime: 'standard',
          manualStatus: null,
          notes: `Imported from GHL on ${new Date().toLocaleDateString()}`,
          materials: [{ item: '', qty: '', unit: 'panels' }],
          installComplete: false,
          costingDone: false,
          laborType: 'crew',
          crewDays: '',
          crewAdjustment: '',
          crewAdjustmentNote: '',
          extraLaborCost: '',
          extraLaborNote: '',
          subAmount: '',
          actualMaterialCost: '',
          otherCosts: '',
          otherCostsNote: '',
          installNotes: '',
          attachments: [],
        };
        jobs.unshift(newJob); // Add to top of list
      }

      console.log('Created/updated job from Deposit Paid');
    }

    else if (stageNorm.includes('installation scheduled') || stageNorm.includes('installation_scheduled')) {
      // Find existing job and add install date
      const existingJobIdx = jobs.findIndex(j => j.ghlOpportunityId === opportunityId);
      if (existingJobIdx >= 0) {
        jobs[existingJobIdx].installDate = installDate || jobs[existingJobIdx].installDate;
        console.log('Updated install date on existing job');
      }
    }

    // Save back to Supabase
    payload.jobs = jobs;
    await supabase.from('app_data').upsert({
      id: 'main',
      payload,
      updated_at: new Date().toISOString()
    });

    return res.status(200).json({ success: true, stage: stageNorm, jobsCount: jobs.length });

  } catch (err) {
    console.error('Webhook error:', err);
    return res.status(500).json({ error: err.message });
  }
}
