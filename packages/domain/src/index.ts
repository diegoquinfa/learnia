export {
  DomainError,
  ERROR_CODES,
  type ErrorCode,
  type ErrorParams,
} from './errors'
export {
  LESSON_PROJECTION_VERSION,
  MAX_FOCUS_SELECTION,
  TUTOR_FOCUS_HEADER,
  projectLesson,
  tutorFocusSchema,
  type LessonBlock,
  type LessonProjection,
  type LessonSection,
  type TutorFocus,
} from './lesson-projection'
export {
  canEditCourse,
  canInviteToCourse,
  computeUserCapabilities,
  courseCoverColorSchema,
  courseRoleSchema,
  instanceRoleSchema,
  registrationModeSchema,
  userCapabilitiesSchema,
  type CourseCoverColor,
  type CourseRole,
  type InstanceRole,
  type RegistrationMode,
  type UserCapabilities,
} from './roles'
