import type { SiteConfig, SiteContent } from "../types";

export const SITE_CONFIG: SiteConfig = {
  title: "Kyle Aringo Acuña",
  author: "Kyle Aringo Acuña",
  description:
    "I am a student in Bulacan State University and pursuing BS Information Systems. Currently a 2nd year student.",
  lang: "en",
  siteLogo: "/acuna-kyle.png",
  navLinks: [
    { text: "Leadership", href: "/#leadership" },
    { text: "Work", href: "/#work-experience" },
    { text: "Projects", href: "/#projects" },
    { text: "About", href: "/#about" },
    { text: "Blog", href: "/blog" },
  ],
  socialLinks: [
    { text: "Facebook", href: "https://www.facebook.com/giyu.gg/" },
    { text: "X", href: "https://x.com/GiyuGG_" },
    { text: "LinkedIn", href: "https://www.linkedin.com/in/kyleacunaxd/" },
    { text: "Github", href: "https://github.com/giyugg/" },
    { text: "Youtube", href: "https://www.youtube.com/@giyugg_vrnt" },
  ],
  socialImage: "/zen-og.png",
  canonicalURL: "https://astro-zen.vercel.app",
};

export const SITE_CONTENT: SiteContent = {
  hero: {
    name: "Kyle Aringo Acuña",
    specialty: "AWS SBG - BulSU, Associate Executive Secretary",
    summary:
      "2nd-year BS Information Systems student at Bulacan State University. Building web apps, exploring cloud architecture, and managing operations across four campus tech and media organizations.",
    email: "acuna.kyle.bsis@gmail.com",
    image: "/acuna-kyle-longform.png",
  },
  leadershipExperience: [
    {
      company: "AWS Student Builder Group - BulSU",
      companyUrl: "https://www.awssbgbulsu.cloud/team",
      position: "Associate Executive Secretary",
      startDate: "August 2026",
      endDate: "Present",
      summary: [
        "Starting out as a Multimedia Artist at AWS Student Builder Group - BulSU, I stepped up into the role of Associate Executive Secretary, where I support the Executive Office in streamlining internal operations, event logistics, documentation, and media production. Transitioning from creative design to organizational leadership gave me a holistic view of how tech communities run behind the scenes while ensuring our initiatives stay sharp and well-coordinated.",
        "Through the organization, Me and my friends on AWS SBG - BulSU actively participated in AWS events and conferences, gaining firsthand exposure to cloud computing, modern infrastructure, and emerging industry trends.",
        "Beyond the technical sessions, attending these in-person AWS events became a great opportunity to build my professional network. Meeting fellow builders, speakers, and industry professionals face-to-face—and staying connected with them via LinkedIn—helped me expand my circle within the local tech community and learn directly from people already working in the field."
      ],
    },
    {
      company: "BulSU Microsoft Student Community",
      companyUrl: "https://bulsumsc.org/",
      position: "Procurement Officer",
      startDate: "August 2026",
      endDate: "Present",
      summary: [
        "Helps with Executive Board on passing documents and representing as a Procurement Officer in the community.",
        "Also serving on Wesbite Development Team as QA and Testing Officer, where I help with testing the website and providing feedback to the development team.",
      ],
    },
    {
      company: "CURSOR Publication - Bulacan State University",
      position: "Photojournalist",
      startDate: "August 2025",
      endDate: "Present",
      summary: [
        "At CURSOR Publication, I produced visual journalism for campus events and student-led protests, capturing real-time social and political moments in fast-paced public environments. Beyond on-the-ground coverage, I managed the post-production workflow by selecting, editing, and curating high-impact photo sets for publication and official documentation.",
        "Beyond publication assignments, covering a wide range of university events became a hands-on learning ground that significantly sharpened my photography skills. Being behind the lens across diverse campus activities taught me how to adapt quickly to shifting lighting, unpredictable crowds, and candid moments—turning every event into an opportunity to refine my composition, technical control, and visual storytelling."
      ],
    },
    {
      company: "BSIS A.Y. 2025-2029 Class Section Officer",
      position: "Class President",
      startDate: "June 2025",
      endDate: "Present",

      summary: [
        "Serving as Class President for the first time pushed me to step up as both a student leader and a problem-solver. Managing section coordination, schedules, and day-to-day class responsibilities quickly highlighted the need for practical tools to stay organized and productive—inspiring me to build custom software solutions like an automated attendance tracker to streamline our routine workflows.",
        "Through building these productivity-driven tools from scratch, I picked up hands-on web development skills along the way. Turning real classroom bottlenecks into functional web applications taught me how to bridge leadership with technology, sparking my continuous growth in building user-focused systems."
      ],
    }
  ],
  workExperience: [
    {
      company: "oneVRNT",
      companyUrl: "https://onevrnt.vercel.app/#talent",
      position: "Founder and Current CEO",
      startDate: "January 2023",
      endDate: "Present",
      summary: [
        "I am known as GiyuGG. I created oneVRNT for us to have a platform where we can show our bondings and moments as a friend group. We are a group of content creators, gamers, and streamers.",
        "Started as a semi-professional Mobile Legends team, and later transitioned into a group of osu! players and now as a content creators.",
        "We hosted a tournament on osu! and in the future, we might host tournaments and also sponsor events for other gaming communities and events.",
      ],
    },
    // Reserved for additional work experience:
    // {
    //   company: "Company Name",
    //   companyUrl: "https://example.com",
    //   position: "Your Role",
    //   startDate: "Month YYYY",
    //   endDate: "Present",
    //   summary: [
    //     "Key responsibility or achievement.",
    //   ],
    // },
  ],
  projects: [
    {
      name: "Schedule TBA",
      summary: "It brings class schedules, real-time friend availability, group coordination, and personal grade tracking into a single web application. Inspired by UPLB Tool's Room TBA.",
      linkPreview: "https://scheduletba.vercel.app/",
      linkSource: "https://github.com/giyugg/schedule-tba",
      image: "/schedule-tba.png",
    },
    {
      name: "Attendly",
      summary: "For class president and officers to keep track of their classmates' attendance and generate reports for submission to the school.",
      linkSource: "https://github.com/giyugg/AttendanceTrackerForSection",
      image: "/attendly-attendance.png",
    },
  ],
  about: {
    description:
      "I am a student in Bulacan State University and pursuing BS Information Systems. Currently a 2nd year student.",
    image: "/acuna-kyle-longform.png",
  },
};

// #5755ff
