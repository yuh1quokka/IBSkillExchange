/** Firestore documents:
 * users: {uid, username, email, classId, avatar, createdAt}
 * skills: {userId, sellerName, classId, title, subject, category, description, duration, availableDate, startTime, createdAt, isActive}
 * bookings: {buyerId, buyerName, sellerId, sellerName, skillId, skillTitle, subject, classId, duration, availableDate, startTime, bookingTime, status, completedAt}
 * notifications: {userId, classId, title, message, type, read, createdAt}
 * studySessions: {userId, classId, startAt, endAt, pauseAt, resumeAt, activePeriods, studyMinutes, dayKey, createdAt}
 * classes: {className, members, createdAt}
 */
export const BOOKING_STATUS = { RESERVED: 'reserved', COMPLETED: 'completed', CANCELLED: 'cancelled' };
