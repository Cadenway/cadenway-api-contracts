import { describe, expect, it } from 'vitest';

import {
  USER_STATUS_MESSAGE_CHANGED_V1,
  eventSchemas,
  userStatusMessageChangedV1Schema,
  type UserStatusMessageChangedV1,
} from '../../packages/contracts/src/generated/events/identity-service';
import {
  GetStatusMessageInternalResponse,
  SetStatusMessageInternalBody,
  SetStatusMessageInternalResponse,
} from '../../packages/contracts/src/generated/validators/internal/identity-service';
import {
  GetStatusMessageResponse,
  SetStatusMessageBody,
  SetStatusMessageResponse,
} from '../../packages/contracts/src/generated/validators/public/auth';

// Pins what identity-service, the gateway and the web application rely on for the status message:
// one line of at most 80 characters with a visible character, a closed request body that names a
// "Clear after" choice instead of an instant, and pictogram and choice sets that may grow in
// responses and events.

/**
 * Constant USER_ID
 *
 * @description
 * UUID v7 standing for the account of Camille Martin, the signed-in user of the mockup data.
 *
 * @type {string}
 */
const USER_ID: string = '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b30';

/**
 * Constant IN_A_MEETING_INPUT
 *
 * @description
 * The "In a meeting" suggestion of the mockup, as the dialog saves it with "1 h".
 *
 * @type {{ icon: string; text: string; clearAfter: string }}
 */
const IN_A_MEETING_INPUT: { icon: string; text: string; clearAfter: string } = {
  icon: 'users',
  text: 'In a meeting',
  clearAfter: '1-hour',
};

/**
 * Constant IN_A_MEETING
 *
 * @description
 * The same message as identity-service stores it, cleared one hour after the save.
 *
 * @type {{ icon: string; text: string; clearAfter: string; clearsAt: string | null }}
 */
const IN_A_MEETING: { icon: string; text: string; clearAfter: string; clearsAt: string | null } = {
  ...IN_A_MEETING_INPUT,
  clearsAt: '2026-11-24T10:00:00Z',
};

/**
 * Constant BODIES
 *
 * @description
 * The public and internal validators of the request body, which share one schema.
 *
 * @type {readonly (typeof SetStatusMessageBody)[]}
 */
const BODIES: readonly (typeof SetStatusMessageBody)[] = [
  SetStatusMessageBody,
  SetStatusMessageInternalBody,
];

/**
 * Constant RESPONSES
 *
 * @description
 * The public and internal validators of the read and save responses, which share one schema.
 *
 * @type {readonly (typeof GetStatusMessageResponse)[]}
 */
const RESPONSES: readonly (typeof GetStatusMessageResponse)[] = [
  GetStatusMessageResponse,
  SetStatusMessageResponse,
  GetStatusMessageInternalResponse,
  SetStatusMessageInternalResponse,
];

describe('status message routes', () => {
  it('accepts the suggestions of the mockup with each "Clear after" choice', () => {
    for (const body of BODIES) {
      for (const clearAfter of ['30-minutes', '1-hour', '4-hours', 'today', 'never']) {
        expect(body.safeParse({ ...IN_A_MEETING_INPUT, clearAfter }).success, clearAfter).toBe(
          true,
        );
      }
      expect(
        body.safeParse({ icon: 'headphones', text: 'Focusing', clearAfter: 'never' }).success,
      ).toBe(true);
      expect(body.safeParse({ ...IN_A_MEETING_INPUT, text: '  In a meeting  ' }).success).toBe(
        true,
      );
      expect(body.safeParse({ ...IN_A_MEETING_INPUT, text: 'x'.repeat(80) }).success).toBe(true);
      expect(
        body.safeParse({ ...IN_A_MEETING_INPUT, text: '\u{1F4BB}'.repeat(40) }).success,
        '40 emoji take 80 UTF-16 code units',
      ).toBe(true);
      expect(
        body.safeParse({
          ...IN_A_MEETING_INPUT,
          text: '\u200BDevelopment \u{1F469}\u200D\u{1F4BB}',
        }).success,
      ).toBe(true);
    }
  });

  it('accepts new status icons when setting and reading a message', () => {
    for (const icon of ['clock-countdown', 'flag']) {
      for (const body of BODIES) {
        expect(body.parse({ ...IN_A_MEETING_INPUT, icon })).toMatchObject({ icon });
      }
      for (const response of RESPONSES) {
        const statusMessage: typeof IN_A_MEETING = { ...IN_A_MEETING, icon };
        expect(response.parse({ statusMessage, version: 4 }).statusMessage).toEqual(statusMessage);
      }
    }
  });

  it('refuses a blank or invisible text, a text over 80 UTF-16 code units and a text of several lines', () => {
    for (const body of BODIES) {
      for (const text of [
        '',
        '   ',
        ' \u3000',
        '\u200B\u200D\u2060',
        '\u3164',
        ' \u2800 ',
        'x'.repeat(81),
        '\u{1F4BB}'.repeat(41),
        'In a\nmeeting',
        'In a\tmeeting',
        'In a\u0085meeting',
        'In a\u2028meeting',
        'In a meeting\u2029',
      ]) {
        expect(body.safeParse({ ...IN_A_MEETING_INPUT, text }).success, JSON.stringify(text)).toBe(
          false,
        );
      }
    }
  });

  it('refuses the bidirectional controls anywhere in the text', () => {
    for (const body of BODIES) {
      for (const control of [
        '\u202A',
        '\u202B',
        '\u202C',
        '\u202D',
        '\u202E',
        '\u2066',
        '\u2069',
      ]) {
        for (const text of [
          `${control}In a meeting`,
          `In a ${control}meeting`,
          `In a meeting${control}`,
        ]) {
          expect(
            body.safeParse({ ...IN_A_MEETING_INPUT, text }).success,
            JSON.stringify(text),
          ).toBe(false);
        }
      }
    }
  });

  it('closes the body, its pictograms and its choices, and requires every member', () => {
    for (const body of BODIES) {
      expect(body.safeParse({ ...IN_A_MEETING_INPUT, icon: 'rocket' }).success).toBe(false);
      expect(body.safeParse({ ...IN_A_MEETING_INPUT, clearAfter: '2-hours' }).success).toBe(false);
      expect(body.safeParse({ ...IN_A_MEETING_INPUT, version: 2 }).success).toBe(false);
      expect(
        body.safeParse({ ...IN_A_MEETING_INPUT, clearsAt: IN_A_MEETING.clearsAt }).success,
      ).toBe(false);
      expect(body.safeParse({ icon: 'users', text: 'In a meeting' }).success).toBe(false);
      expect(
        body.safeParse({ icon: 'users', text: 'In a meeting', clearsAt: IN_A_MEETING.clearsAt })
          .success,
      ).toBe(false);
    }
  });

  it('answers the version, no message as null, and reads values added by a later version', () => {
    for (const response of RESPONSES) {
      expect(response.parse({ statusMessage: null, version: 0 })).toEqual({
        statusMessage: null,
        version: 0,
      });
      expect(response.safeParse({ statusMessage: IN_A_MEETING, version: 4 }).success).toBe(true);
      expect(
        response.safeParse({
          statusMessage: { ...IN_A_MEETING, clearAfter: 'never', clearsAt: null },
          version: 4,
        }).success,
      ).toBe(true);
      expect(
        response.safeParse({
          statusMessage: { ...IN_A_MEETING, icon: 'rocket', clearAfter: 'tomorrow' },
          version: 4,
        }).success,
      ).toBe(true);
      expect(response.safeParse({ statusMessage: IN_A_MEETING_INPUT, version: 4 }).success).toBe(
        false,
      );
      expect(response.safeParse({ statusMessage: null }).success).toBe(false);
      expect(response.safeParse({ statusMessage: null, version: -1 }).success).toBe(false);
      expect(response.safeParse({}).success).toBe(false);
    }
  });
});

describe('user.status-message-changed.v1', () => {
  it('carries the message after a set, and null after a clear', () => {
    const set: UserStatusMessageChangedV1 = {
      id: '019a7a10-3b4c-7d5e-8f6a-1b2c3d4e5f60',
      occurredAt: '2026-11-24T09:00:00Z',
      organizationId: null,
      actor: { type: 'user', id: USER_ID },
      version: 4,
      userId: USER_ID,
      statusMessage: IN_A_MEETING,
    };
    expect(eventSchemas[USER_STATUS_MESSAGE_CHANGED_V1]).toBe(userStatusMessageChangedV1Schema);
    expect(userStatusMessageChangedV1Schema.safeParse(set).success).toBe(true);
    expect(
      userStatusMessageChangedV1Schema.safeParse({ ...set, version: 5, statusMessage: null })
        .success,
    ).toBe(true);
    expect(
      userStatusMessageChangedV1Schema.safeParse({ ...set, organizationId: USER_ID }).success,
    ).toBe(false);
    expect(
      userStatusMessageChangedV1Schema.safeParse({ ...set, statusMessage: IN_A_MEETING_INPUT })
        .success,
    ).toBe(false);
    expect(
      userStatusMessageChangedV1Schema.safeParse({
        ...set,
        statusMessage: { ...IN_A_MEETING, text: 'In a\nmeeting' },
      }).success,
    ).toBe(false);
  });

  it('keeps an event readable when a later version adds a member, a pictogram or a choice', () => {
    const later: Record<string, unknown> = {
      id: '019a7a10-3b4c-7d5e-8f6a-1b2c3d4e5f60',
      occurredAt: '2026-11-24T09:00:00Z',
      organizationId: null,
      actor: { type: 'user', id: USER_ID },
      version: 4,
      userId: USER_ID,
      statusMessage: { ...IN_A_MEETING, icon: 'rocket', clearAfter: 'tomorrow', emoji: true },
      reason: 'later',
    };
    expect(userStatusMessageChangedV1Schema.safeParse(later).success).toBe(true);
  });
});
