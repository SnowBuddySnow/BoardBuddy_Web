/** Header for application requests made while admitted to the server's waiting room. */
export function admissionHeaders(ticket?: string | null): Record<string, string> | undefined {
    return ticket ? { 'X-Admission-Ticket': ticket } : undefined;
}
