// Editing-state shapes for the Create/Edit job form. Bilingual text is kept
// as parallel EN/AR strings while editing and converted to the API's
// { en, ar } objects by buildJobPayload.
import type {
  CustomFieldInputType,
  EmploymentType,
  GroupFieldInputType,
  JobFieldConfig,
  WorkArrangement,
} from '../../../../types/jobPositions';

export type { CustomFieldInputType, EmploymentType, GroupFieldInputType, WorkArrangement };

export type JobSpecDraft = {
  spec: string;
  specAr?: string;
  weight: number;
};

export type SubFieldDraft = {
  fieldId: string;
  label: string;
  labelAr?: string;
  inputType: GroupFieldInputType;
  isRequired: boolean;
  choices?: string[];
  choicesAr?: string[];
};

export type CustomFieldDraft = {
  fieldId: string;
  label: string;
  labelAr?: string;
  inputType: CustomFieldInputType;
  isRequired: boolean;
  minValue?: number;
  maxValue?: number;
  choices?: string[];
  choicesAr?: string[];
  subFields?: SubFieldDraft[];
  displayOrder: number;
};

export type JobForm = {
  companyId: string;
  departmentId: string;
  /** HR position (Org structure) the job recruits for; '' when none. */
  positionId: string;
  jobCode: string;
  title: string;
  titleAr: string;
  description: string;
  descriptionAr: string;
  salary: number;
  /** '' = the company's default currency. */
  salaryCurrency: string;
  /** Interview pass mark in %, '' = none. */
  interviewPassMark: string;
  /** Interview kit: stages with their questions. */
  interviewKits: KitStageForm[];
  salaryVisible: boolean;
  fieldConfig: JobFieldConfig;
  bilingual: boolean;
  /** Used when not bilingual: the one language the job is written in. */
  language: 'en' | 'ar';
  openPositions: number;
  registrationStart: string;
  registrationEnd: string;
  allowedStatuses: string[];
  hideAfterRegistrationEnd: boolean;
  termsAndConditions: string[];
  termsAndConditionsAr: string[];
  jobSpecs: JobSpecDraft[];
  customFields: CustomFieldDraft[];
  employmentType: EmploymentType;
  workArrangement: WorkArrangement;
  /** City/area, shown on the form and sent to Google for Jobs. */
  locationCity: string;
  /** ISO 3166-1 alpha-2 country code, e.g. "EG". */
  locationCountry: string;
};

export type SetJobForm = React.Dispatch<React.SetStateAction<JobForm>>;

// A company's configured applicant status (company settings).
export type CompanyStatusOption = {
  _id?: string;
  id?: string;
  name?: string | { en?: string; ar?: string };
  color?: string;
};

// Saved and recommended field templates share this shape.
export type LibraryField = {
  fieldId: string;
  label?: unknown;
  description?: unknown;
  inputType: string;
  isRequired?: boolean;
  minValue?: number;
  maxValue?: number;
  choices?: unknown[];
  groupFields?: LibraryGroupField[];
  subFields?: LibraryGroupField[];
};

export type LibraryGroupField = {
  fieldId?: string;
  label?: unknown;
  inputType: string;
  isRequired?: boolean;
  choices?: unknown[];
};

export type Translate = (key: string, ns?: string, params?: Record<string, string | number>) => string;

export type KitQuestionForm = {
  _id?: string;
  question: string;
  score: number;
  answerType: string;
  description?: string;
  tags?: string[];
  choices?: { text: string; score?: number }[];
};
export type KitStageForm = { _id?: string; name: string; passMark: string; questions: KitQuestionForm[] };
