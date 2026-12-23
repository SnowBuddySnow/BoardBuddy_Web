import { FlaskConical, School, ShieldCheck, SlidersHorizontal, UserCog } from 'lucide-react';

export const developerNavigation = [
    { id: 'developer_center', label: '기능·운영 설정', description: '출시 플래그·운영 중단·가입 정책', group: '서비스 제어', icon: SlidersHorizontal },
    { id: 'user_admin', label: '사용자 권한', description: '회원 유형과 운영 권한', group: '관리 도구', icon: UserCog },
    { id: 'crew_admin', label: '크루 생성 검토', description: '크루 사전 등록과 생성 승인', group: '관리 도구', icon: ShieldCheck },
    { id: 'school_admin', label: '학교 카탈로그', description: '학교와 이메일 도메인', group: '관리 도구', icon: School },
    { id: 'signup_audit', label: '가입 점검', description: '소셜 로그인·가입 흐름 진단', group: '진단', icon: FlaskConical },
] as const;

export type DeveloperDestination = typeof developerNavigation[number]['id'];
