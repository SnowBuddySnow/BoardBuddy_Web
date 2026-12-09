import {
    PRIVACY_CONSENT,
    TERMS_OF_SERVICE,
    THIRD_PARTY_PROVISION_CONSENT,
} from './legalDocuments';

/** Required agreements presented at signup (PIPA-separated collection/use and third-party provision). */
export const SIGNUP_TERMS = {
    service: TERMS_OF_SERVICE,
    privacy: PRIVACY_CONSENT,
    thirdParty: THIRD_PARTY_PROVISION_CONSENT,
};
