import { useEffect } from 'react';
import type { View } from './routes';

export const APP_TITLE = 'BoardBuddy';

/** Screen names for the document title (WCAG 2.4.2). Keep them in step with each screen's heading. */
export const viewTitles: Record<View, string> = {
    developer_center: '기능·운영 설정',
    login: '로그인',
    home: '홈',
    season_calendar: '크루 달력',
    reservation: '예약하기',
    stats: '이용 현황',
    season_house_matrix: '시즌방 이용 현황',
    season_house_settings: '시즌방 설정',
    season_house_invite: '공동 시즌방 초대',
    season_passes: '이용권 관리',
    guest_invite_send: '게스트 초대',
    guest_reservation: '게스트 예약',
    guest_access: '게스트 이용',
    my_reservations: '나의 달력',
    crew_detail: '나의 크루',
    crew_invite: '크루 초대',
    crew_member: '크루 멤버',
    crew_settings: '크루 설정',
    crew_permissions: '멤버·권한 관리',
    crew_create: '크루 만들기',
    crew_admin: '크루 생성 검토',
    school_admin: '학교 카탈로그 관리',
    user_admin: '사용자 가입·권한 관리',
    signup_audit: '프로덕션 가입 점검',
    search_crew: '크루 검색',
    onboarding: '시작하기',
    user_info: '회원가입',
    profile_type_confirmation: '프로필 선택',
    student_verification: '학교 이메일 인증',
    my_page: '내 정보',
    account_info: '계정 관리',
    role_guide: '역할별 권한',
    notifications: '알림',
    parties: '이벤트 둘러보기',
    event_detail: '이벤트 상세',
    my_parties: '나의 이벤트',
    operations_center: '운영 센터',
    dashboard_parties: '이벤트 관리',
    dashboard_event_new: '새 이벤트 만들기',
    dashboard_event_detail: '이벤트 운영',
    dashboard_event_edit: '이벤트 정보 수정',
    dashboard_groups: '호스트 그룹',
    dashboard_group_detail: '호스트 그룹 상세',
    organizer_invite: '호스트 그룹 초대',
    public_events: '공개 이벤트',
    public_event: '이벤트 신청',
    non_member_lookup: '비회원 신청 조회',
    privacy_policy: '개인정보처리방침',
    terms_of_service: '이용약관',
};

export const documentTitleFor = (view: View): string => {
    const screen = viewTitles[view];
    return screen ? `${screen} · ${APP_TITLE}` : APP_TITLE;
};

/** Updates the browser tab title whenever the screen changes, including back/forward navigation. */
export const useDocumentTitle = (view: View): void => {
    useEffect(() => {
        document.title = documentTitleFor(view);
    }, [view]);
};
