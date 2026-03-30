/* eslint-disable no-console */
/**
 * Focused seed: inserts license_type and provider_type reference items.
 *
 * Run with:  ts-node src/database/seeds/seed-reference-data.ts
 *
 * Idempotent — skips existing rows, updates label/description/sortOrder on re-run.
 */
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { ReferenceItem } from '../entities';

dotenv.config();

type RefSeed = {
  category: string;
  value: string;
  label: string;
  description: string;
  sortOrder: number;
};

const referenceItems: RefSeed[] = [
  // ── license_type ──────────────────────────────────────────────────────────
  // PRC-issued professional licenses (Philippines)
  {
    category: 'license_type',
    value: 'rpy',
    label: 'Registered Psychologist (RPsy)',
    description:
      'PRC-licensed under RA 10029 – Psychology Act of 2009. Qualified to provide psychological assessment, counseling, and psychotherapy.',
    sortOrder: 1,
  },
  {
    category: 'license_type',
    value: 'rpm',
    label: 'Registered Psychometrician (RPm)',
    description:
      'PRC-licensed under RA 10029 – Psychology Act of 2009. Qualified to administer and interpret psychological tests.',
    sortOrder: 2,
  },
  {
    category: 'license_type',
    value: 'rgc',
    label: 'Registered Guidance Counselor (RGC)',
    description:
      'PRC-licensed under RA 9258 – Guidance and Counseling Act of 2004. Qualified to provide guidance and counseling services.',
    sortOrder: 3,
  },
  {
    category: 'license_type',
    value: 'md_psychiatry',
    label: 'Medical Doctor – Psychiatry (MD)',
    description:
      'PRC-licensed medical doctor with residency and board certification in psychiatry. Qualified to diagnose, prescribe, and provide psychotherapy.',
    sortOrder: 4,
  },
  {
    category: 'license_type',
    value: 'rsw',
    label: 'Registered Social Worker (RSW)',
    description:
      'PRC-licensed under RA 4373 – Social Work Act. Qualified to provide psychosocial assessments and counseling services.',
    sortOrder: 5,
  },
  {
    category: 'license_type',
    value: 'rn_psychiatric',
    label: 'Registered Nurse – Psychiatric Specialty (RN)',
    description:
      'PRC-licensed nurse with a postgraduate specialty in psychiatric/mental health nursing.',
    sortOrder: 6,
  },
  // Specialty certifications recognised in PH EAP practice
  {
    category: 'license_type',
    value: 'ceap',
    label: 'Certified Employee Assistance Professional (CEAP)',
    description:
      'International certification from the Employee Assistance Professionals Association (EAPA) for EAP practitioners.',
    sortOrder: 7,
  },
  {
    category: 'license_type',
    value: 'cbt_cert',
    label: 'Certified CBT Therapist',
    description:
      'Certification in Cognitive Behavioral Therapy from a recognised training body (e.g., Beck Institute, BABCP).',
    sortOrder: 8,
  },
  {
    category: 'license_type',
    value: 'emdr_cert',
    label: 'EMDR Certified Therapist',
    description:
      'Certification in Eye Movement Desensitization and Reprocessing (EMDR) therapy from EMDRIA or an equivalent body.',
    sortOrder: 9,
  },
  {
    category: 'license_type',
    value: 'rpt',
    label: 'Registered Play Therapist (RPT)',
    description:
      'Credential issued by the Association for Play Therapy (APT). Specialises in child and adolescent therapeutic play.',
    sortOrder: 10,
  },
  {
    category: 'license_type',
    value: 'atr',
    label: 'Art Therapist Registered (ATR)',
    description:
      'Credential issued by the Art Therapy Credentials Board (ATCB). Specialises in art-based therapeutic interventions.',
    sortOrder: 11,
  },
  {
    category: 'license_type',
    value: 'lmft',
    label: 'Licensed Marriage & Family Therapist (LMFT)',
    description:
      'Therapy license for practitioners specialising in relational, couples, and family systems therapy.',
    sortOrder: 12,
  },
  {
    category: 'license_type',
    value: 'phd_psychology',
    label: 'Doctor of Psychology / PhD (Clinical)',
    description:
      'Doctoral-level qualification in clinical or counseling psychology (PhD, PsyD, or EdD).',
    sortOrder: 13,
  },
  {
    category: 'license_type',
    value: 'foreign_license',
    label: 'Foreign Professional License',
    description:
      'Valid counseling or psychology license issued by a regulatory body outside the Philippines.',
    sortOrder: 14,
  },

  // ── provider_status — employment / engagement type ─────────────────────
  {
    category: 'provider_status',
    value: 'full_time',
    label: 'Full-time',
    description: 'Provider is employed on a full-time basis.',
    sortOrder: 1,
  },
  {
    category: 'provider_status',
    value: 'part_time',
    label: 'Part-time',
    description: 'Provider is employed on a part-time basis.',
    sortOrder: 2,
  },
  {
    category: 'provider_status',
    value: 'consultant',
    label: 'Consultant',
    description: 'Provider engaged as an independent consultant.',
    sortOrder: 3,
  },

  // ── provider_type — role / specialty classification ───────────────────────
  {
    category: 'provider_type',
    value: 'eap_counselor',
    label: 'EAP Counselor',
    description: 'Employee Assistance Program counselor providing direct counseling services.',
    sortOrder: 1,
  },
  {
    category: 'provider_type',
    value: 'life_coach',
    label: 'Life Coach',
    description: 'Provider specializing in life coaching and personal development.',
    sortOrder: 2,
  },
  {
    category: 'provider_type',
    value: 'legal_consultant',
    label: 'Legal Consultant',
    description: 'Provider specializing in legal advice and guidance.',
    sortOrder: 3,
  },
  {
    category: 'provider_type',
    value: 'financial_consultant',
    label: 'Financial Consultant',
    description: 'Provider specializing in financial advice and planning.',
    sortOrder: 4,
  },
  {
    category: 'provider_type',
    value: 'trainer',
    label: 'Trainer',
    description: 'Provider delivering psychoeducation, seminars, and group training.',
    sortOrder: 5,
  },
  {
    category: 'provider_type',
    value: 'consultant_training',
    label: 'Consultant - Training',
    description: 'Consultant provider focused on organizational training and development.',
    sortOrder: 6,
  },
];

async function seedReferenceData() {
  const dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'powervision',
    username: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD,
    entities: [ReferenceItem],
    synchronize: false,
    // nosemgrep: problem-based-packs.insecure-transport.js-node.bypass-tls-verification.bypass-tls-verification
    ssl:
      process.env.DB_SSL === 'true'
        ? { rejectUnauthorized: process.env.NODE_ENV === 'production' }
        : false,
  });

  await dataSource.initialize();
  console.log('Connected to database. Seeding reference data...');

  const repo = dataSource.getRepository(ReferenceItem);
  let inserted = 0;
  let updated = 0;

  for (const data of referenceItems) {
    const existing = await repo.findOne({
      where: { category: data.category, value: data.value },
    });

    if (!existing) {
      await repo.save(repo.create({ ...data, isActive: true, isSystem: true }));
      console.log(`  + [${data.category}] ${data.value} — created`);
      inserted++;
    } else {
      Object.assign(existing, {
        label: data.label,
        description: data.description,
        sortOrder: data.sortOrder,
        isSystem: true,
      });
      await repo.save(existing);
      console.log(`  ~ [${data.category}] ${data.value} — updated`);
      updated++;
    }
  }

  console.log(`\nDone: ${inserted} created, ${updated} updated.`);
  console.log(`  license_type     × 14`);
  console.log(`  provider_status  × 3  (full_time, part_time, consultant)`);
  console.log(
    `  provider_type    × 6  (eap_counselor, life_coach, legal_consultant, financial_consultant, trainer, consultant_training)`,
  );

  await dataSource.destroy();
  process.exit(0);
}

seedReferenceData().catch((err) => {
  console.error('Reference data seed failed:', err);
  process.exit(1);
});
