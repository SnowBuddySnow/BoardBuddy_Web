export interface ApiResponse<T> {
    code: number;
    message: string;
    data: T;
}

export type UserType = 'GENERAL' | 'REGULAR' | 'KUSBF';
export type UniversityVerificationStatus = 'NOT_VERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface CrewDetail {
    unmanaged?: boolean;
    crewId?: number;
    crewName?: string;
    crew_id: number;
    name: string;
    univ: string;
    role?: string;
    crewPin?: string;
    reservation_day?: string;
    reservation_time?: string;
    reservation_offset?: number;
    reservationOpenDay: string | null;
    reservationOpenTime: string | null;
    reservationOpenOffsetDays: number | null;
    reservationPeriodLimitDays: number; // e.g., 7
    dailyCapacity: number;
    status: string; // "ACTIVE"
    created_at: string;
    updated_at: string;
    president_name: string;
    member_count: number;
    profile_image_url: string | null;
    isCapacityLimited: boolean;
    kusbfAssociated?: boolean;
    seasonHouseActive?: boolean;
    seasonHouseGuestEnabled?: boolean;
    teachingEnabled?: boolean;
    reservationWindowDays?: number | null;
    reservationAlwaysOpen?: boolean;
    seasonHouseId?: number | null;
    seasonHouseName?: string | null;
    seasonHouseShared?: boolean;
    schoolVerificationRequired: boolean;
    schoolVerificationEnforcementEnabled?: boolean;
    configuredSchoolVerificationRequired?: boolean;
    verifiedSchoolAutoJoinEnabled?: boolean;
    /** 무조건 승인 모드: invitation links and crew search requests join at once. */
    inviteLinkAutoJoinEnabled?: boolean;
    /** 가입 신청 불가: crew search takes no requests; invitation links still work. */
    joinRequestsClosed?: boolean;
}

export interface CrewSimple {
    crewId: number;
    crewName: string;
}

export interface UserDetail {
    userId: number;
    userCode: string;
    name: string;
    email: string;
    role: string;
    userType?: UserType;
    universityVerificationStatus?: UniversityVerificationStatus;
    birthDate: string;
    school: string | null;
    studentId: string | null;
    gender: string;
    phoneNumber: string;
    profileImageUrl: string;
    socialId: string;
    socialProvider: string;
    socialProviders?: string[];
    /** 전화번호 제공 항상 동의. */
    phoneSharingAlways?: boolean;
    isRegistered: boolean;
    createdAt: string;
    updatedAt: string;
    crew: CrewSimple | null;
}

export interface CrewMember {
    user_id: number;
    name: string;
    student_id: string;
    role: string; // "MEMBER", etc.
}
export interface CrewApplicant {
    applicationId: number;
    userId: number;
    userName: string;
    userType: UserType;
    schoolName: string;
    studentId: string;
    universityVerificationStatus: UniversityVerificationStatus;
    profileImageUrl?: string | null;
    status: string; // "PENDING", etc.
    created_at?: string;
}

// --- New Reservation DTOs ---

export interface ReservationCreateRequest {
    stayPolicyVersion?: number;
    dates: string[];
    guestId?: number;
    /** 이번만 동의: share my phone number with the house managers for these stays. */
    phoneSharingConsent?: boolean;
}

export interface ReservationResultResponse {
    date: string;
    reservationId?: number;
    status?: string;
    waitlistPosition?: number;
    attempts: number;
    success: boolean;
    message?: string;
    verificationRequired?: boolean;
}

export interface ReservationCreateResponse {
    crewId: number;
    accountId: number;
    results: ReservationResultResponse[];
}

export interface CrewDaySummaryResponse {
    crewId: number;
    crewName: string;
    shortName: string;
    badgeColor: string;
    guaranteedCapacity: number;
    confirmedCount: number;
    waitingCount: number;
}

export type WaitlistReason = 'CREW_QUOTA_FULL' | 'HOUSE_FULL' | 'GUEST_QUOTA_FULL';

export interface ReservationBookingResponse {
    settlementStatus?: 'UNPAID' | 'PAID' | 'WAIVED' | 'REFUNDED' | null;
    settlementUpdatedAt?: string | null;
    /** Manager-only settlement details; absent when the stay has nothing to collect. */
    settlementAmountKrw?: number | null;
    settlementDepositorName?: string | null;
    settlementNote?: string | null;
    /** Manager-only, and only when the member agreed to share it for this stay or always. */
    participantPhoneNumber?: string | null;
    memberRole?: string | null;
    teachingRequested?: boolean;
    participantName?: string | null;
    participantGender?: 'MALE' | 'FEMALE' | null;
    stayCompleted?: boolean;
    reservationId: number;
    participantAccountId?: number;
    guestId?: number;
    requestedByAccountId?: number;
    crewId?: number | null;
    crewName?: string | null;
    crewShortName?: string | null;
    crewColor?: string | null;
    status: string;
    waitlistPosition?: number;
    waitlistReason?: WaitlistReason | null;
    quotaOverridden?: boolean;
    lateApplication?: boolean;
    paymentStatus?: PaymentStatus | null;
    managerMemo?: string | null;
}

export interface ReservationDayResponse {
    bookable?: boolean;
    cancellable?: boolean | null;
    opensAt?: string | null;
    unavailableReason?: string | null;
    /** REGULAR, LATE_AUTO or LATE_REVIEW while bookable. */
    bookingMode?: 'REGULAR' | 'LATE_AUTO' | 'LATE_REVIEW' | null;
    reservationDayId: number | null;
    crewId: number;
    seasonHouseId?: number | null;
    seasonHouseName?: string | null;
    shared?: boolean;
    reservationDate: string;
    capacityLimited: boolean;
    capacity: number;
    confirmedCount: number;
    waitingCount: number;
    canManageReservations: boolean;
    crewSummaries?: CrewDaySummaryResponse[];
    reservations: ReservationBookingResponse[];
}

/** Whether one night can be booked right now, straight from the server's rule (KST wall time in opensAt). */
export interface ReservationDayAvailability {
    date: string;
    bookable: boolean;
    opensAt: string | null;
    unavailableReason: string | null;
    bookingMode?: 'REGULAR' | 'LATE_AUTO' | 'LATE_REVIEW' | null;
}

export interface ReservationDaysPrepareRequest {
    from: string;
    to: string;
}

// --- End New Reservation DTOs ---

export interface CrewInfoUpdateRequest {
    inviteLinkAutoJoinEnabled?: boolean;
    seasonHouseGuestEnabled?: boolean;
    teachingEnabled?: boolean;
    reservationWindowDays?: number | null;
    reservationAlwaysOpen?: boolean;
    crewName: string;
    reservationOpenDay: string;
    reservationOpenTime: string;
    reservationOpenOffsetDays: number;
    reservationPeriodLimitDays: number;
    dailyCapacity: number;
    isCapacityLimited: boolean;
    schoolVerificationRequired: boolean;
    verifiedSchoolAutoJoinEnabled?: boolean;
}

export interface CrewUsageStatistic {
    user_id: number;
    name: string;
    usage_count: number;
    profile_image_url?: string | null;
}

export interface MyApplication {
    application_id: number;
    crew_id: number;
    crew_name: string;
    status: string; // "PENDING" | "APPROVED" | "REJECTED"
    created_at: string;
    processed_at: string | null;
}

/** @deprecated Replaced by ReservationDayResponse */
export interface ReservationDetail {
    date: string;
    status: string;
    booked: number;
    waitingCount: number;
    capacity: number;
    member_list: {
        reservation_id: number;
        user_id: number;
        name: string;
        profile_image_url: string | null;
        teaching: boolean;
        role: string;
        phoneNumber?: string;
        registered_by_name?: string;
        reservation_time?: string;
    }[];
    waiting_member_list: unknown[];
    my_reservation: unknown | null;
}

/** @deprecated */
export interface MyReservation {
    date: string;
    status: string;
    reservation_id: number;
    crew_id?: number;
    created_at?: string;
    teaching: boolean;
    waiting_order?: number | null;
}

/** @deprecated */
export interface MyCalendarResponse {
    my_reservations: MyReservation[];
    usage_count: number;
}

/** @deprecated */
export interface CrewCalendarDayCount {
    crew_id: number;
    short_name: string;
    color: string;
    count: number;
}

export interface CrewCalendarResponse {
    calendar: {
        date: string;
        occupancy_status: 'LOW' | 'MEDIUM' | 'HIGH';
        confirmed_count?: number;
        crew_counts?: CrewCalendarDayCount[];
    }[];
    my_reservations: {
        date: string;
        status: string;
        reservation_id: number;
        waiting_order: number | null;
        teaching?: boolean;
    }[] | null;
    season_house_id?: number | null;
    season_house_name?: string | null;
    shared?: boolean;
    capacity?: number | null;
}

/** @deprecated Replaced by ReservationCreateResponse */
export interface ReservationResponse {
    reservationId: number;
    status: string;
}

/** @deprecated */
export interface ReservationInfo {
    date: string;
    status: string;
    teaching: boolean;
    reservation_id: number;
    crew_id: number;
    crew_name: string;
    created_at: string;
    user_id: number;
    user_name: string;
    user_role: string;
    is_guest_reservation: boolean;
    guest_id: number | null;
    guest_name: string | null;
    can_apply_teaching: boolean;
    can_delete: boolean;
    waiting_position: number | null;
}

// --- Event DTOs ---

export type EventStatus = 'DRAFT' | 'OPEN' | 'CLOSED' | 'CANCELLED';
export type EventPlanningMode = 'MANAGER_PLANNED' | 'MEMBER_PLANNED';
export type VisibilityType = 'PUBLIC' | 'CREW_LIMITED' | 'INVITE_ONLY' | 'LINK_ONLY';
export type JoinPolicy = 'INSTANT' | 'APPROVAL_REQUIRED' | 'INVITE_ONLY' | 'PUBLIC';
export type ParticipantStatus = 'JOINED' | 'PENDING' | 'CONSENT_PENDING' | 'CANCELLED' | 'REMOVED' | 'NONE';
export type PaymentStatus = 'UNPAID' | 'PAID';
export type ConsentCategory =
    | 'RISK_ACKNOWLEDGEMENT'
    | 'PERSONAL_INFORMATION_COLLECTION_USE'
    | 'PERSONAL_INFORMATION_THIRD_PARTY_PROVISION'
    | 'SENSITIVE_INFORMATION'
    | 'EMERGENCY_CONTACT'
    | 'MEDICATION_INFORMATION'
    | 'DIETARY_ACCESSIBILITY'
    | 'MARKETING'
    | 'PHOTO_VIDEO_USE'
    | 'OTHER';
export type ConsentResponseType =
    | 'CHECKBOX'
    | 'TEXT'
    | 'TEXTAREA'
    | 'EMAIL'
    | 'PHONE'
    | 'NUMBER'
    | 'DATE'
    | 'TIME'
    | 'URL'
    | 'INFORMATION';

export interface Event {
    id: number;
    eventCode?: string | null;
    title: string;
    description: string;
    activityType: string;
    planningMode: EventPlanningMode;
    applicationStartsAt?: string | null; // ISO LocalDateTime
    startsAt: string; // ISO LocalDateTime
    endsAt?: string; // ISO LocalDateTime
    locationName: string | null;
    locationAddress: string | null;
    capacity: number;
    capacityLimited?: boolean;
    groupizeEnabled?: boolean;
    parentEventId?: number | null;
    parentEventTitle?: string | null;
    groupizeAdmissionAllowed?: boolean | null;
    crewMemberLimit?: number | null;
    consentWindowMinutes?: number | null;
    paymentRequired?: boolean;
    participationFee?: number | null;
    paymentCurrency?: string | null;
    paymentDeadlineAt?: string | null;
    status: EventStatus;
    visibilityType: VisibilityType;
    joinPolicy: JoinPolicy;
    createdByUserId?: number;
    organizerGroupId: number | null;
    organizerGroupName?: string | null;
    hostCrewId?: number | null;
    hostCrewName?: string | null;
    coHostCrewId?: number | null;
    coHostCrewName?: string | null;
    /** Explicit event-detail permission. Older servers and list responses may omit it. */
    canInviteGuests?: boolean;
    allowNonMemberApplications?: boolean;
    kusbfAssociated?: boolean;
    joinedCount?: number;
    currentUserStatus?: ParticipantStatus | null;
    createdAt?: string;
    updatedAt?: string;
}

export interface EventParticipant {
    id: number;
    eventEventId?: number;
    eventId?: number;
    userId: number;
    userName?: string | null;
    status: ParticipantStatus;
    paymentStatus?: PaymentStatus | null;
    managerMemo?: string | null;
    joinedAt?: string;
    createdAt?: string;
    cancelledAt?: string | null;
    consentDueAt?: string | null;
    consentCompletedAt?: string | null;
    cancellationReason?: string | null;
    declaredSchoolName?: string | null;
    declaredCrewName?: string | null;
    convertedFromNonMember?: boolean;
}

export interface EventChatAccess {
    chatUrl: string | null;
    chatPasscode: string | null;
    chatInstructions: string | null;
}

export interface ConsentItem {
    id: number;
    category: ConsentCategory;
    title: string;
    content: string;
    contentHash: string;
    responseType: ConsentResponseType;
    required: boolean;
    displayOrder: number;
    documentVersion: number;
}

export interface ConsentItemInput {
    category: ConsentCategory;
    title: string;
    content: string;
    responseType: ConsentResponseType;
    required: boolean;
    displayOrder: number;
}

export interface ConsentConfiguration {
    consentWindowMinutes: number | null;
    items: ConsentItem[];
    configurationLocked?: boolean;
}

export interface ConsentConfigurationInput {
    consentWindowMinutes: number | null;
    items: ConsentItemInput[];
}

export interface ConsentAnswer {
    consentItemId: number;
    agreed: boolean | null;
    responseText: string | null;
    documentVersion: number;
    contentHash: string;
    respondedAt: string;
}

export interface ConsentDraftAnswer {
    consentItemId: number;
    agreed: boolean | null;
    responseText: string | null;
    documentVersion: number;
    contentHash: string;
    updatedAt: string | null;
}

export interface ParticipantConsentState {
    participantStatus: ParticipantStatus;
    consentDueAt: string | null;
    consentCompletedAt: string | null;
    items: ConsentItem[];
    responses: ConsentAnswer[];
    drafts: ConsentDraftAnswer[];
}

export interface ConsentResponseInput {
    consentItemId: number;
    documentVersion: number;
    contentHash: string;
    agreed: boolean | null;
    responseText: string | null;
}

export type ConsentPrivacyLevel = 'GENERAL' | 'PERSONAL' | 'SENSITIVE';

export interface ManagerConsentResponseItem {
    id: number;
    title: string;
    category: ConsentCategory;
    responseType: ConsentResponseType;
    required: boolean;
    displayOrder: number;
    privacyLevel: ConsentPrivacyLevel;
}

export interface ManagerConsentResponseAnswer {
    consentItemId: number;
    agreed: boolean | null;
    responseText: string | null;
    masked: boolean;
    respondedAt: string;
}

export interface ManagerConsentResponseParticipant {
    participantId: number;
    /** Unique across members and non-members, whose participantIds can be equal. */
    participantKey?: string;
    accountId: number | null;
    displayName: string;
    status: ParticipantStatus;
    consentCompletedAt: string | null;
    answers: ManagerConsentResponseAnswer[];
}

export interface ManagerConsentResponseSheet {
    eventId: number;
    eventTitle: string;
    items: ManagerConsentResponseItem[];
    participants: ManagerConsentResponseParticipant[];
    canRevealSensitive: boolean;
    canExport: boolean;
    privateValuesRevealed: boolean;
}

export interface EventPaymentPolicy {
    paymentRequired: boolean;
    participationFee: number | null;
    paymentCurrency: string | null;
    bankName: string | null;
    bankAccountNumber: string | null;
    bankAccountHolder: string | null;
    paymentDeadlineAt: string | null;
    paymentInstructions: string | null;
    refundPolicy: string | null;
}

export interface EventRefundPolicy {
    refundPolicy: string | null;
}

export interface OrganizerGroup {
    id: number;
    groupCode?: string;
    name: string;
}

export interface OrganizerGroupMembership {
    id: number;
    groupId: number;
    userId: number;
    crewId?: number | null;
    crewName?: string | null;
    role: 'EVENT_GROUP_OWNER' | 'EVENT_GROUP_MANAGER' | 'EVENT_GROUP_VIEWER';
    userName: string;
}

export interface OrganizerGroupCrew {
    id: number;
    crewId: number;
    crewName: string;
}

export interface OrganizerDirectAddCandidate {
    accountId: number;
    displayName: string;
    crewId: number;
    crewName: string;
    crewRole: 'CREW_MEMBER' | 'CREW_MANAGER' | 'CREW_CAPTAIN';
}

export interface OrganizerGroupInvitation {
    id: number;
    invitationCode: string;
    groupId: number;
    groupName: string;
    invitedAccountId: number;
    invitedAccountCode: string;
    invitedCrewId: number;
    invitedCrewName: string;
    invitedByAccountId: number;
    proposedRole: 'EVENT_GROUP_MANAGER' | 'EVENT_GROUP_VIEWER';
    status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'REVOKED';
    createdAt: string;
}

export type OrganizerInviteEligibilityPolicy =
    | 'ASSIGNED_EVENT_MANAGER_ONLY'
    | 'CREW_LEADERS_OR_EVENT_MANAGERS';

export type OrganizerGroupInviteLinkStatus =
    | 'ACTIVE'
    | 'EXPIRED'
    | 'EXHAUSTED'
    | 'REVOKED';

export interface OrganizerGroupInviteLink {
    id: number;
    inviteLinkCode: string;
    groupId: number;
    groupName: string;
    proposedRole: 'EVENT_GROUP_MANAGER' | 'EVENT_GROUP_VIEWER';
    eligibilityPolicy: OrganizerInviteEligibilityPolicy;
    expiresAt: string;
    maxUses: number | null;
    usedCount: number;
    status: OrganizerGroupInviteLinkStatus;
    createdAt: string;
}

export interface CreatedOrganizerGroupInviteLink {
    inviteLink: OrganizerGroupInviteLink;
    token: string;
}

export interface OrganizerGroupInviteLinkPreview {
    inviteLinkCode: string;
    groupId: number;
    groupName: string;
    proposedRole: 'EVENT_GROUP_MANAGER' | 'EVENT_GROUP_VIEWER';
    eligibilityPolicy: OrganizerInviteEligibilityPolicy;
    expiresAt: string;
    maxUses: number | null;
    usedCount: number;
    status: OrganizerGroupInviteLinkStatus;
    eligible: boolean;
    eligibilityReason: string;
}

export interface OrganizerGroupInviteLinkAcceptance {
    membershipId: number;
    groupId: number;
    groupName: string;
    crewId: number;
    crewName: string;
    role: 'EVENT_GROUP_MANAGER' | 'EVENT_GROUP_VIEWER';
}
