export type ParentPersonDetails = {
  name: string;
  relationPrefix: string;
  parentOne: string;
  parentTwo: string;
};

export type CoupleDetailsConfig = {
  groom: ParentPersonDetails;
  bride: ParentPersonDetails;
};

export type InvitationConfig = {
  coupleNames: {
    first: string;
    second: string;
    invitationLine: string;
  };
  coupleDetails: CoupleDetailsConfig;
  logo: string;
  song: {
    src: string;
    startSeconds: number;
  };
  wedding: {
    startsAt: string;
    timeZone: string;
    celebrationMessage: string;
    datesLabel: string;
    scratchLabel: string;
  };
  countdown: {
    kicker?: string;
    title: string;
    supportingText?: string;
    artAspect: number;
  };
};

/** Central configuration for the Vaibhav & Sanskruti wedding invitation. */
export const invitation: InvitationConfig = {
  coupleNames: {
    first: "Vaibhav",
    second: "Sanskruti",
    invitationLine: "ARE GETTING MARRIED",
  },
  coupleDetails: {
    groom: {
      name: "Vaibhav",
      relationPrefix: "S/o",
      parentOne: "Mrs. Suvarna",
      parentTwo: "Mr. Nilesh Nachankar",
    },
    bride: {
      name: "Sanskruti",
      relationPrefix: "D/o",
      parentOne: "Mrs. Neelam",
      parentTwo: "Mr. Prafull Zade",
    },
  },
  logo: "/images/vs-peacock-logo.png",
  song: {
    src: "/audio/tainu-leke.mp3",
    startSeconds: 25,
  },
  wedding: {
    startsAt: "2027-01-01T00:00:00+05:30",
    timeZone: "Asia/Kolkata",
    celebrationMessage: "The celebrations have begun",
    datesLabel: "1st January 2027",
    scratchLabel: "Scratch me",
  },
  countdown: {
    title: "Countdown to Forever",
    supportingText: "",
    artAspect: 736 / 1308,
  },
};
