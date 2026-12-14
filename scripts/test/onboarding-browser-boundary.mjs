export const installOnboardingBoundary = async (page, { origin = 'http://127.0.0.1:5188', installClock = true } = {}) => {
    if (installClock) await page.clock.install({ time: new Date('2026-11-13T00:00:00.000Z') });
    const state = { token: 'a'.repeat(43), newUser: true, signupPrefill: null, applied: false, approved: false, unavailable: false, role: 'CREW_MEMBER',
        requests: [], invitations: [], groups: [], profileBody: null, errors: [], cancelledFetches: [], unknown: [], traffic: [], credentialInUrl: false, publicAuth: false };
    state.managedEvent = { id: 9101, title: '함께하는 주말 이벤트', description: '가상 운영 이벤트', activityType: 'EVENT', planningMode: 'MANAGER_PLANNED', organizerGroupId: 1, organizerGroupName: '로컬 호스트', startsAt: '2027-01-01T09:00:00', endsAt: '2027-01-01T18:00:00', capacity: 20, joinedCount: 0, status: 'DRAFT', visibilityType: 'PUBLIC', joinPolicy: 'APPROVAL_REQUIRED', kusbfAssociated: false };
    state.participants = [{ id: 71, userId: 99102, userName: '가상 부원', status: 'PENDING', createdAt: '2026-11-13T00:00:00', paymentStatus: null, managerMemo: '' }];
    state.writes = [];
    state.crewOverrides = {};
    // A pass holder's stay has nothing to collect, so it carries no settlement.
    state.seedReservation = { participantName: '가상 부원', reservationId: 77, participantAccountId: 99102, status: 'CONFIRMED', paymentStatus: null, settlementStatus: null, settlementUpdatedAt: null, managerMemo: null };
    state.signupEmailProofs = {};
    state.paygNightFeeKrw = 17000;
    state.seasonPasses = {}; state.stayAnnouncements = []; state.notifications = [];
    state.delayBookingMs = 0;
    state.policy = {version:0,active:true, dailyCapacity:20, capacityLimited:true, teachingEnabled:true, openDayOfWeek:'WEDNESDAY',openTimeKst:'20:00:00',openOffsetDays:7,bookingWindowDays:7,windowCountVersion:2,cancelCutoffDayOffset:0,cancelCutoffTimeKst:'04:00:00',guestEnabled:true,guestApprovalMode:'INVITE_REQUIRED',guestDailyCapacity:3,guestPerNightFeeKrw:25000};
    state.removedMemberships = [];
    state.removalFutureCount = 0;
    state.seasonOpen = false; state.bookings = []; state.nextBookingId = 80;
    const passView = id => {
        const pass=state.seasonPasses[id];if(!pass)return {registered:false,name:null,startsOn:null,endsOn:null,totalNights:null,usedNights:0,reservedNights:0,remainingNights:null};
        const committed=state.bookings.filter(item=>item.participantAccountId===id&&item.status==='CONFIRMED');
        const usedNights=committed.filter(item=>item.stayCompleted).length,reservedNights=committed.length-usedNights;
        return {...pass,passType:pass.passType??'ALLOWANCE',paygPerNightFeeKrw:state.paygNightFeeKrw,perNightFeeKrw:pass.passType==='PAYG'?state.paygNightFeeKrw:0,usedNights,reservedNights,remainingNights:pass.totalNights==null?null:Math.max(0,pass.totalNights-usedNights-reservedNights)};
    };
    const savePass = (id, body) => { const existing = state.seasonPasses[id]; return { ...body, registered: true, startsOn: body.startsOn ?? existing?.startsOn ?? '2026-10-01', endsOn: body.endsOn ?? existing?.endsOn ?? '2027-03-31' }; };
    // WebKit reports a same-origin fetch it cancelled (the page navigated or re-rendered mid-request) as a page
    // error ending in "due to access control checks". The app already handles the rejected request, and the mocked
    // API is same-origin, so record these apart instead of failing the journey. Any other message still fails it.
    const cancelledFetch = message => message.endsWith('due to access control checks.') && message.includes(new URL(origin).host);
    page.on('pageerror', error => (cancelledFetch(error.message) ? state.cancelledFetches : state.errors).push(error.message));
    await page.context().addInitScript(() => {
        window.Kakao = { isInitialized: () => true, init() {}, Auth: { login: ({ success }) => { queueMicrotask(() => success({ access_token: 'synthetic-provider-only' })); } } };
    });
    await page.route('**/*', async route => {
        const request = route.request(); const url = new URL(request.url());
        if (url.hostname === 'api.open-meteo.com' && url.pathname === '/v1/forecast') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({current:{temperature_2m:-2,weather_code:71}})});
        if (url.origin !== origin) return route.abort('blockedbyclient');
        if (!url.pathname.startsWith('/__scenario_api')) return route.continue();
        if (request.url().includes(state.token)) state.credentialInUrl = true;
        const path = url.pathname.slice('/__scenario_api'.length); const method = request.method();
        state.traffic.push({ path, method });
        if (path === '/feature-flags' && method === 'GET') return route.fulfill({
            status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' },
            body: JSON.stringify({ flags: { 'season-guest-self-booking': true } }),
        });
        const respond = (data, status = 200, message = 'Synthetic scenario') => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ code: status, message, data }) });
        if (path === '/public/crew-invitations/preview') {
            if (request.headers().authorization) state.publicAuth = true;
            return state.unavailable ? respond(null, 404, 'Invitation is unavailable') : respond({ crewName: '가상 크루', schoolName: '한국대학교', expiresAt: '2027-01-01T00:00:00', approvalRequired: true });
        }
        if (path === '/crew-invitations/accept') { state.applied = true; return respond({ crewId: 17, status: state.approved ? 'JOINED' : 'PENDING' }); }
        if (path === '/auth/social/kakao') return respond({ accountId: 99101, accessToken: state.newUser ? 'synthetic-pending' : 'synthetic-active', refreshToken: state.newUser ? null : 'synthetic-refresh', status: state.newUser ? 'PENDING_PROFILE' : 'ACTIVE', userType: 'REGULAR', signupPrefill: state.signupPrefill });
        if (path === '/signup-policy') return respond({ studentEnabled: true, regularEnabled: true, version: 1 });
        if (path === '/schools') return respond([
            { id: 1, name: '한국대학교', schoolCode: 'MAIN', aliases: ['한국대'], emailDomains: [] },
            { id: 2, name: '한국대학교', schoolCode: 'CAMPUS', aliases: ['제2캠퍼스'], emailDomains: ['campus.ac.kr', 'students.mail.campus.ac.kr'] },
        ]);
        if (path === '/accounts/phone-verifications') return respond({ challengeId: 'synthetic-challenge', retryAfterSeconds: 0 }, 202);
        if (path === '/accounts/phone-verifications/synthetic-challenge/confirm') return respond({ accountId: 99101, accessToken: 'synthetic-verified', resolution: 'VERIFIED', status: 'PENDING_PROFILE' });
        if (path === '/accounts/99101/profile') { state.profileBody = request.postDataJSON(); return respond({ accessToken: 'synthetic-active', refreshToken: 'synthetic-refresh' }); }
        if (path === '/accounts/onboarding/school-email-verifications' && method === 'POST') { const body=request.postDataJSON(); const challengeId=`school-proof-${Object.keys(state.signupEmailProofs).length+1}`; state.signupEmailProofs[challengeId]={...body,verified:false}; return respond({challengeId,maskedEmail:'me***@campus.ac.kr',expiresAt:'2027-01-01T00:00:00',retryAfterSeconds:0,expiresInSeconds:900}); }
        if (path.startsWith('/accounts/onboarding/school-email-verifications/')) { const id=path.split('/')[4]; const proof=state.signupEmailProofs[id]; if(!proof)return respond(null,404); if(method==='POST'){ if(request.postDataJSON().code!=='123456')return respond(null,400);proof.verified=true; }return respond({challengeId:id,verified:proof.verified,maskedEmail:'me***@campus.ac.kr'}); }
        if (path === '/accounts/onboarding') return respond({ verifiedPhoneNumber: null });
        if (path === '/users/me') return respond({ userId: 99101, name: '가상 회원', role: state.role, userType: 'REGULAR', isRegistered: true, crew: state.approved ? { crewId: 17, crewName: '가상 크루' } : null });
        if (path === '/crews/17' && method === 'PATCH') {
            if (state.role !== 'CREW_CAPTAIN') return respond(null, 403);
            Object.assign(state.crewOverrides, request.postDataJSON()); return respond(null);
        }
        if (path === '/crews/17') return respond({ crewId: 17, crew_id: 17, crewName: '가상 크루', name: '가상 크루', univ: '한국대학교', status: 'ACTIVE', role: state.role, member_count: 2, seasonHouseActive: state.seasonOpen, dailyCapacity: 20, teachingEnabled: true, ...state.crewOverrides });
        if (path === '/crews/17/members') return respond([{user_id:99101,name:'가상 회원',role:state.role},{user_id:99102,name:'가상 부원',role:'CREW_MEMBER'}]);
        if (path === '/crews/17/managers') return respond([]);
        if (path === '/operations/crews/17/members') return respond([{membershipId:101,accountId:99101,displayName:'가상 회원',crewRole:state.role},...(!state.removedMemberships.includes(102)?[{membershipId:102,accountId:99102,displayName:'가상 부원',crewRole:'CREW_MEMBER'}]:[])]);
        if (path === '/operations/context') return respond({ permissions: state.role === 'CREW_CAPTAIN' ? ['RESERVATIONS_MANAGE', 'CREW_MEMBERS_MANAGE', 'CREW_MANAGERS_ASSIGN', 'PARTIES_CREATE', 'PARTIES_MANAGE', 'EVENT_GROUPS_CREATE', 'EVENT_GROUPS_VIEW', 'EVENT_GROUPS_MANAGE'] : state.role === 'CREW_MANAGER' ? ['RESERVATIONS_MANAGE', 'CREW_MEMBERS_MANAGE'] : [] });
        const houseView = () => ({...state.policy, seasonHouseId:50, publicCode:'SH000000050', name:state.houseName ?? '가상 크루 시즌방', shared:false, version:state.policy.version ?? 0, canManage:true, myCrewId:17, myCrewRole:'OWNER', totalGuaranteedCapacity:0, sharedPoolCapacity:state.policy.dailyCapacity, crews:[{linkId:1,crewId:17,crewCode:'CR000000017',crewName:'가상 크루',displayLabel:'가상',effectiveShortName:'가상',badgeColor:'BLUE',role:'OWNER',guaranteedCapacity:0,teachingEnabled:true,guestEnabled:true,guestApprovalMode:'INVITE_REQUIRED',guestPerNightFeeKrw:25000,joinedAt:'2026-11-01T00:00:00'}]});
        if (path === '/crews/17/season-house' || path === '/season-houses/50') return respond(houseView());
        if (path === '/season-houses/50/policy' && method === 'PUT') {state.houseName=request.postDataJSON().name;state.policy.version++;return respond(houseView());}
        if (path === '/season-houses/50/invitations') {
            if(method==='GET')return respond(state.houseInvitations ?? []);
            const invitation={id:'house-invite',seasonHouseId:50,createdByCrewName:'가상 크루',proposedGuaranteedCapacity:request.postDataJSON().proposedGuaranteedCapacity,status:'AVAILABLE',expiresAt:'2027-01-01T00:00:00',usedAt:null,usedByCrewName:null,revokedAt:null,createdAt:'2026-11-13T00:00:00'};
            state.houseInvitations=[invitation];return respond({invitation,token:'synthetic-house-invite-12345678901234567890123'});
        }
        if (path === '/crews/17/season-house/policy') {
            if(method==='PUT'){Object.assign(state.policy,request.postDataJSON());state.writes.push({path,body:request.postDataJSON()});}
            return respond({...state.policy,active:state.seasonOpen});
        }
        if (path === '/crews/17/season-house/policy/preview') {
            if(state.previewError)return respond(null,503);
            const p={...state.policy,...request.postDataJSON()};
            const window=day=>{const start=new Date(`2026-11-${day}T12:00:00Z`);start.setUTCDate(start.getUTCDate()+p.openOffsetDays);const end=new Date(start);end.setUTCDate(end.getUTCDate()+Math.max(0,p.bookingWindowDays-1));return {opensAt:`2026-11-${day}T${p.openTimeKst}`,startsOn:start.toISOString().slice(0,10),endsOn:p.bookingWindowDays?end.toISOString().slice(0,10):null};};
            const current=window('11'),next=window('18');const cutoff=new Date(`${next.startsOn}T12:00:00Z`);cutoff.setUTCDate(cutoff.getUTCDate()+p.cancelCutoffDayOffset);
            return respond({serverNowKst:'2026-11-13T09:00:00',active:p.active,current,next,exampleCancelCutoffAt:`${cutoff.toISOString().slice(0,10)}T${p.cancelCutoffTimeKst}`});
        }
        if (path === '/crews/17/season-house/charges' && method === 'PUT') {
            const body=request.postDataJSON();const item=state.bookings.find(item=>item.reservationId===body.reservationId)??state.seedReservation;
            if(body.checkExpectedPaymentStatus && body.expectedPaymentStatus!==item.settlementStatus)return respond(null,409);
            item.settlementStatus=body.paymentStatus;item.paymentStatus=['PAID','UNPAID'].includes(body.paymentStatus)?body.paymentStatus:null;item.settlementUpdatedAt=`2026-11-13T00:00:${String(state.writes.length+1).padStart(2,'0')}`;
            state.writes.push({path,body});return respond({id:1,chargeKind:'STAY_USAGE_FEE',reservationId:item.reservationId,amountKrw:25000,paymentStatus:item.settlementStatus,updatedAt:item.settlementUpdatedAt});
        }
        if (path === '/crews/17/operations/today' && method === 'GET') return respond({ date: '2026-11-15', pendingJoinRequests: 0, unpaidCharges: 0, pendingGuestApprovals: 0, staysTonight: state.bookings.filter(item => item.status === 'CONFIRMED').length });
        if (/^\/crews\/17\/operations\/members\/\d+\/unpaid$/.test(path) && method === 'GET') return respond({ unpaidCount: 0 });
        if (path === '/crews/17/applications' && method === 'GET') return respond([]);
        if (path === '/crews/17/season-house/usage-summary') return respond({from:url.searchParams.get('from'),to:url.searchParams.get('to'),members:[],guests:[]});
        if (path.startsWith('/crews/17/memberships/102/removal')) {
            const impact={membershipId:102,accountId:99102,alreadyRemoved:state.removedMemberships.includes(102),futureReservationCount:state.removalFutureCount,futureReservationDates:state.removalFutureCount?['2026-12-01']:[],retainedPassCount:1,unpaidChargeCount:1};
            if(method==='POST'){if(state.removalFutureCount)return respond(null,400,'미래 숙박 예약·대기를 먼저 정리해 주세요.');state.removedMemberships.push(102);state.writes.push({path,body:request.postDataJSON()});impact.alreadyRemoved=true;}
            return respond(impact);
        }
        if (path === '/admin/crews' && method === 'POST') { const item = { id: 17, name: request.postDataJSON().name, approvalStatus: 'APPROVED', status: 'ACTIVE', createdAt: '2026-11-13T00:00:00' }; state.requests.push(item); state.approved = true; state.role = 'CREW_CAPTAIN'; return respond(item, 201); }
        if (path === '/admin/crews') return respond({ crews: state.requests, schools: [], developerAccess: false });
        if (path === '/notifications/unread-count') return respond({ count: 0 });
        if (path === '/notifications') return respond({ items: state.notifications, unreadCount: state.notifications.filter(item=>!item.read).length });
        if (/^\/notifications\/\d+\/read$/.test(path) && method === 'PATCH') { state.notifications.find(item=>item.id===Number(path.split('/')[2])).read=true; state.stayAnnouncements.filter(item=>item.id===Number(path.split('/')[2])).forEach(item=>item.recipients.filter(recipient=>recipient.accountId===99101).forEach(recipient=>recipient.read=true)); return respond(null); }
        if (path === '/crews/17/season-stays/passes' || path === '/crews/17/season-stays/passes/payg') {
            if (!['CREW_CAPTAIN','CREW_MANAGER'].includes(state.role)) return respond(null,403);
            if(method==='PUT') {
                const body=request.postDataJSON();
                if(state.passAssignmentError)return respond(null,400,'이미 확정된 박수보다 적게 설정할 수 없습니다.');
                if(!body.memberIds.length||body.memberIds.some(id=>![99101,99102].includes(id)))return respond(null,403);
                body.memberIds.forEach(id=>{state.seasonPasses[id]=savePass(id,{name:body.name,totalNights:body.totalNights,passType:body.passType});});
                state.writes.push({path,body});return respond({updated:body.memberIds.length});
            }
            const all=[{accountId:99101,name:'가상 회원',studentNumber:'20260001',role:state.role},{accountId:99102,name:'가상 부원',studentNumber:'20260002',role:'CREW_MEMBER'}];
            const query=url.searchParams.get('query')??'';const page=Number(url.searchParams.get('page')??0),size=Number(url.searchParams.get('size')??30);
            const filtered=all.filter(item=>item.name.includes(query)||item.studentNumber.includes(query));
            return respond({paygPerNightFeeKrw:state.paygNightFeeKrw,items:filtered.slice(page*size,(page+1)*size).map(item=>({...item,pass:passView(item.accountId),completedNights:state.bookings.filter(booking=>booking.participantAccountId===item.accountId&&booking.status==='CONFIRMED'&&booking.stayCompleted).length})),total:filtered.length,page,size});
        }
        if (/^\/crews\/17\/season-stays\/passes\/\d+\/history$/.test(path)) {
            if(!['CREW_CAPTAIN','CREW_MANAGER'].includes(state.role))return respond(null,403);
            const id=Number(path.split('/').at(-2));const page=Number(url.searchParams.get('page')??0),size=Number(url.searchParams.get('size')??10);
            const items=state.bookings.filter(item=>item.participantAccountId===id).sort((a,b)=>b.date.localeCompare(a.date)).map(item=>({reservationId:item.reservationId,date:item.date,status:item.status,completed:item.stayCompleted===true}));
            return respond({items:items.slice(page*size,(page+1)*size),total:items.length,page,size});
        }
        if (path.includes('/season-stays/pass')) {
            const id = path.endsWith('/pass') ? 99101 : Number(path.split('/').at(path.endsWith('/payg') ? -2 : -1));
            if (method === 'PUT') { if(!['CREW_CAPTAIN','CREW_MANAGER'].includes(state.role))return respond(null,403); state.seasonPasses[id] = savePass(id,request.postDataJSON()); }
            const pass = state.seasonPasses[id];
            if (!pass) return respond({registered:false});
            const usedNights=state.bookings.filter(item=>item.participantAccountId===id&&item.status==='CONFIRMED'&&item.stayCompleted).length;
            const reservedNights=state.bookings.filter(item=>item.participantAccountId===id&&item.status==='CONFIRMED'&&!item.stayCompleted).length;
            return respond(passView(id));
        }
        if (path === '/crews/17/season-stays/announcements') {
            if (state.role !== 'CREW_CAPTAIN') return respond(null,403);
            if (method === 'POST') {
                const body=request.postDataJSON(); const prior=state.stayAnnouncements.find(item=>item.requestKey===body.requestKey); if(prior)return respond(prior);
                const confirmed=[...state.bookings.filter(item=>item.date===body.date&&item.status==='CONFIRMED'),state.seedReservation];
                const ids=[...new Set(confirmed.map(item=>item.participantAccountId??item.requestedByAccountId))];
                const item={...body,id:state.stayAnnouncements.length+1,stayDate:body.date,sentAt:'2026-11-15T12:00:00',recipients:ids.map(accountId=>({accountId,name:accountId===99101?'가상 회원':'가상 부원',read:false}))};
                state.stayAnnouncements.unshift(item); state.writes.push({path,body});
                if(ids.includes(99101))state.notifications.unshift({id:item.id,type:'STAY_ANNOUNCEMENT',audienceType:'ACCOUNT',senderType:'MANAGER',title:item.title,body:item.body,contextDate:body.date,actionUrl:`?view=my_reservations&date=${body.date}`,channels:['IN_APP'],publishedAt:item.sentAt,read:false});
                return respond(item);
            }
            return respond(state.stayAnnouncements.filter(item=>item.stayDate===url.searchParams.get('date')));
        }
        if (/^\/crews\/17\/season-stays\/reservations\/\d+\/completion$/.test(path)) {
            if(state.role!=='CREW_CAPTAIN')return respond(null,403); const id=Number(path.split('/').at(-2)); const item=state.bookings.find(item=>item.reservationId===id)??state.seedReservation; item.stayCompleted=request.postDataJSON().completed; return respond(null);
        }
        if (path === '/crews/my-applications') return respond(state.applied ? [{ application_id: 71, crew_id: 17, crew_name: '가상 크루', status: state.approved ? 'APPROVED' : 'PENDING' }] : []);
        if (path === '/dashboard/organizer-groups' && method === 'POST') {
            const body = request.postDataJSON();
            const group = { id: state.groups.length + 1, name: body.name, createdAt: '2026-11-13T00:00:00', myRole: 'EVENT_GROUP_OWNER', memberCount: 1, crewCount: 1 };
            state.groups.unshift(group);
            state.writes.push({ path, body });
            return respond(group, 201);
        }
        if (path === '/dashboard/organizer-groups') return respond(state.groups);
        if (path === '/dashboard/organizer-group-invitations') return respond([]);
        if (path === '/crews/17/invitations' && method === 'POST') {
            const item = { id: `synthetic-${state.invitations.length}`, expiresAt: '2027-01-01T00:00:00', maxUses: request.postDataJSON().maxUses, useCount: 0, revokedAt: null, createdAt: '2026-11-13T00:00:00' };
            state.invitations.unshift(item); return respond({ invitation: item, token: 'b'.repeat(43) });
        }
        if (path === '/crews/17/invitations') return respond(state.invitations);
        if (path.startsWith('/crews/17/invitations/') && method === 'DELETE') { state.invitations.find(item => path.endsWith(item.id)).revokedAt = '2026-11-13T01:00:00'; return respond(null); }
        if (path === '/dashboard/event-crew-invitations/incoming' && method === 'GET') return respond([]);
        if (path === '/dashboard/events') return respond([state.managedEvent]);
        if (path === '/dashboard/events/9101' && method === 'PATCH') { const body = request.postDataJSON(); state.writes.push({ path, body }); Object.assign(state.managedEvent, body); return respond(state.managedEvent); }
        if (path === '/dashboard/events/9101') return respond(state.managedEvent);
        if (path === '/dashboard/events/9101/participants') return respond(state.participants);
        if (path === '/dashboard/events/9101/roster') return respond(state.participants.map(part => ({
            participantType: 'MEMBER',
            participantKey: `MEMBER-${part.id}`,
            participantId: part.id,
            userId: part.userId,
            receiptCode: null,
            name: part.userName || '이름 없음',
            schoolName: null,
            crewName: null,
            studentNumber: null,
            maskedPhone: null,
            convertedFromNonMember: false,
            status: part.status,
            paymentStatus: part.paymentStatus ?? null,
            managerMemo: part.managerMemo ?? null,
            joinedAt: part.joinedAt || part.createdAt || '',
            consentAnswers: [],
            canApprove: part.status === 'PENDING',
            canRemove: part.status === 'JOINED',
        })));
        if (path.startsWith('/dashboard/events/9101/participants/') && method === 'PATCH') { const body = request.postDataJSON(); state.writes.push({ path, body }); Object.assign(state.participants[0], body); state.managedEvent.joinedCount = state.participants.filter(item => item.status === 'JOINED').length; return respond(state.participants[0]); }
        if (path === '/events/9101/chat-access') return respond({ chatUrl: null, chatPasscode: null, chatInstructions: null });
        if (path === '/dashboard/events/9101/consents') return respond({ items: [], consentWindowMinutes: null, configurationLocked: true });
        if (path === '/dashboard/events/9101/refund-policy') return respond({ refundPolicy: '' });
        if (path === '/dashboard/events/9101/consent-responses') return respond({ eventId: 9101, eventTitle: state.managedEvent.title, items: [], participants: [], canRevealSensitive: false, canExport: false, privateValuesRevealed: false });
        if (path === '/crews/17/reservations/admission' && method === 'POST') {
            // The house's room has space, so the synthetic member is admitted at once with a ticket.
            const leaving = request.postDataJSON()?.action === 'LEAVE';
            return respond({ status: leaving ? 'LEFT' : 'ADMITTED', sequence: 1, position: null, expiresAt: leaving ? null : Date.now() + 600000, pollAfterMs: 30000, ticket: leaving ? null : 'v1.synthetic.ticket', opensAt: null });
        }
        if (path === '/crews/17/reservations' && method === 'POST') {
            if (state.bookingGate) await state.bookingGate;
            if (state.delayBookingMs) await new Promise(resolve => setTimeout(resolve, state.delayBookingMs));
            const body = request.postDataJSON(); if(body.stayPolicyVersion!==1)return respond(null,400,'숙박일 안내 동의가 필요합니다.'); state.writes.push({ path, body });
            const results = body.dates.map(date => { const item = { date, reservationId: state.nextBookingId++, participantAccountId: 99101, status: 'CONFIRMED' }; state.bookings.push(item); return { ...item, success: true, attempts: 1 }; });
            return respond({ crewId: 17, accountId: 99101, results });
        }
        if (/^\/crews\/17\/reservations\/\d+$/.test(path) && method === 'DELETE') {
            state.writes.push({ path }); state.bookings = state.bookings.filter(item => item.reservationId !== Number(path.split('/').pop()));
            return respond({ success: true, status: 'CANCELED', attempts: 1 });
        }
        if (path === '/crews/17/reservations/77/management' && method === 'PATCH') {
            const body = request.postDataJSON(); state.writes.push({ path, body }); if(body.paymentStatus!=null)state.seedReservation.paymentStatus=body.paymentStatus;state.seedReservation.managerMemo=body.managerMemo??null; return respond(state.seedReservation);
        }
        if (path === '/crews/17/calendar/my') return respond({ usage_count: state.bookings.filter(item => item.status === 'CONFIRMED').length, my_reservations: state.bookings.filter(item => item.participantAccountId === 99101).map(item => ({ date: item.date, status: item.status.toLowerCase(), reservation_id: item.reservationId, waiting_order: item.waitlistPosition, teaching: item.teaching === true })) });
        if (/^\/crews\/17\/reservations\/\d+\/teaching$/.test(path)) {
            const booking = state.bookings.find(item => item.reservationId === Number(path.split('/').at(-2)));
            if (!booking || booking.status !== 'CONFIRMED') return respond(null, 400);
            booking.teaching = method === 'POST'; return respond(booking);
        }
        if (path === '/users/me/reservations') return respond([]);
        if (path === '/users/me/phone-sharing' && method === 'PUT') return respond({ always: request.postDataJSON().always === true });
        if (path === '/crews/17/reservations/days/availability') {
            const from = new Date(`${url.searchParams.get('from')}T00:00:00Z`), to = new Date(`${url.searchParams.get('to')}T00:00:00Z`), days = [];
            for (const day = new Date(from); day <= to; day.setUTCDate(day.getUTCDate() + 1)) {
                const date = day.toISOString().slice(0, 10), closed = date === state.closedDate;
                days.push({ date, bookable: !closed, opensAt: closed ? '2026-11-18T18:00:00' : null, unavailableReason: closed ? 'NOT_OPEN_YET' : null });
            }
            return respond(days);
        }
        if (path.startsWith('/crews/17/reservations/days/')) return respond({ bookable: !path.endsWith(state.closedDate ?? 'unmatched'), opensAt: path.endsWith(state.closedDate ?? 'unmatched') ? '2026-11-18T18:00:00' : null, reservationDayId: 1, crewId: 17, reservationDate: path.split('/').pop(), capacityLimited: true, capacity: 20, confirmedCount: 1 + state.bookings.filter(item => item.date === path.split('/').pop() && item.status === 'CONFIRMED').length, waitingCount: state.bookings.filter(item => item.date === path.split('/').pop() && item.status === 'WAITING').length, canManageReservations: state.role === 'CREW_CAPTAIN', reservations: [...state.bookings.filter(item => item.date === path.split('/').pop()), state.seedReservation] });
        if (path === '/crews/17/calendar') { const month = url.searchParams.get('date').slice(0, 7); return respond({ calendar: [{ date: `${month}-13`, occupancy_status: 'LOW' }, { date: `${month}-14`, occupancy_status: 'MEDIUM' }, { date: `${month}-15`, occupancy_status: 'HIGH' }], my_reservations: state.bookings.map(item => ({ date: item.date, status: item.status.toLowerCase(), reservation_id: item.reservationId })) }); }
        if (path === '/events/9101') return respond({ id: 9101, title: '가상 초대 행사', description: 'Synthetic event', activityType: 'EVENT', planningMode: 'MANAGER_PLANNED', startsAt: '2027-01-01T09:00:00', capacity: 20, joinedCount: 0, status: 'OPEN', visibilityType: 'PUBLIC', joinPolicy: 'APPROVAL_REQUIRED', organizerGroupId: 1, organizerGroupName: 'Synthetic hosts', kusbfAssociated: false, paymentRequired: false, currentUserStatus: null });
        if (path === '/events/9101/refund-policy') return respond({ refundPolicy: '' });
        if (path === '/crews/discover') return respond([{ crewId: 17, crewName: '가상 크루', crewCode: 'TEST', schoolName: '한국대학교', schoolId: 1, memberCount: 2, schoolVerificationRequired: false }]);
        if (path === '/crews/17/applications' && method === 'POST') { state.applied = true; return respond({ crewId: 17, status: 'PENDING' }); }
        if (path === '/events') return respond([]);
        state.unknown.push({ method, path }); return respond(null, 404);
    });
    return state;
};
