import { DomainError, ERROR_CODES, PACKAGE_LIMITS, type PackageProblem } from '@learnia/domain'

/** The API error for a package that cannot be read or written. It never repeats its content. */
export function packageError(problem: PackageProblem): DomainError {
  switch (problem.reason) {
    case 'too_large':
      return packageTooLarge()
    case 'unsupported_version':
      return new DomainError(ERROR_CODES.COURSE_PACKAGE_UNSUPPORTED_VERSION, 422, {
        supported: problem.supported.join(', '),
      })
    case 'invalid':
      return new DomainError(ERROR_CODES.COURSE_PACKAGE_INVALID, 422, {
        issues: problem.issues.map(({ path, code }) => `${path} (${code})`).join(', '),
      })
    default:
      return new DomainError(ERROR_CODES.COURSE_PACKAGE_UNREADABLE, 422)
  }
}

export const packageTooLarge = () =>
  new DomainError(ERROR_CODES.COURSE_PACKAGE_TOO_LARGE, 413, {
    kilobytes: PACKAGE_LIMITS.bytes / 1024,
    rows: PACKAGE_LIMITS.rows,
  })
