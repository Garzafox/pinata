// PROTOTYPE — a use count for GPU resources shared between instances (the region texture of a species, a baked model's
// geometries, the shadow blob). The last release doesn't free at once: a view switch or a portrait remounts its Canvas,
// which releases and acquires again in the same commit, and freeing in between would upload again what was just freed.

/**
 * Counts holders of one shared resource. The release that brings the count to 0 schedules `free` after `graceMs`; an
 * acquire before then cancels it, so `free` runs once the resource has really been unused for that long. A release
 * with no holder left is ignored (it never counts below 0).
 */
export function refcount(free: () => void, graceMs = 2000) {
  let users = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  return {
    acquire() {
      users++
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
    },
    release() {
      if (users === 0) return
      if (--users > 0) return
      timer = setTimeout(() => {
        timer = null
        free()
      }, graceMs)
    },
    /** holders now */
    get users() {
      return users
    },
  }
}
