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
  socialImage: "",
  canonicalURL: "https://giyugg.org",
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
        "Advanced from Multimedia Artist to Associate Executive Secretary, leading internal operations, event logistics, documentation, and media production for the Executive Office.",
        "Actively participate in in-person AWS conferences, events, and technical workshops alongside fellow org builders to gain hands-on exposure to cloud computing and modern infrastructure.",
        "Build and maintain professional connections with AWS speakers, builders, and industry practitioners at live events to expand the organization's local tech network."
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
        "Also serving on Website Development Team as QA and Testing Officer, where I help with testing the website and providing feedback to the development team.",
      ],
    },
    {
      company: "CURSOR Publication - Bulacan State University",
      position: "Photojournalist",
      startDate: "August 2025",
      endDate: "Present",
      summary: [
        "Capture fast-paced visual journalism covering university events, student assemblies, and real-time campus developments.",
        "Handle end-to-end post-production—selecting, color-grading, and curating high-impact photo sets for official publication and documentation.",
        "Adapt quickly to shifting lighting, crowded environments, and candid moments to deliver sharp visual storytelling under live deadlines."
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
    {
      company: "MY Palausport / Hawkeye Marine Inc.",
      companyUrl: "https://palausport.com/home/",
      position: "Marketing Associate",
      startDate: "March 2024",
      endDate: "Present",
      summary: [
        "Delivering marketing media content using video editing, highlighting what the yacht offers in Tubbataha and other Philippine destinations.",
        "Palausport offers yacht charters and tours in the Philippines, and I help with marketing their services through social media and other platforms.",
      ],
    },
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
      "I'm an Information Systems student at Bulacan State University who loves building useful tools and designing thoughtful interfaces, learning best by making things. Outside of code, I'm a photographer and videographer, shooting as a photojournalist for CURSOR Publication and with other university organizations. I'm also an aviation enthusiast, especially when it comes to the Airbus A320 and Boeing 737, and when I'm off the clock, you'll find me gaming and creating content with my friends.",
    carouselBaseUrl: "https://media.giyugg.org",
    carouselPrefix: "about-me/",
    techStackTitle: "Languages, Frameworks & Platforms I Use",
    techStack: [
      {
        name: "TypeScript",
        icon: "https://blog.marksauerutley.com/static/d0050d0772fd9db5ec35f7b69a66b609/6af66/tslogo.png",
      },
      {
        name: "Java",
        icon: "https://images.icon-icons.com/2699/PNG/512/java_logo_icon_168609.png",
      },
      {
        name: "React",
        icon: "https://logos-world.net/wp-content/uploads/2023/08/React-Symbol.png",
      },
      {
        name: "Vercel",
        icon: "https://cdn.prod.website-files.com/68548577ecf813fec457d349/6a84b302e8dc9a6c4f8e1201_Vercel.webp",
      },
      {
        name: "Supabase",
        icon: "https://supabase.com/brand-assets/supabase-logo-green-white-transparent.svg",
      },
      {
        name: "Turso",
        icon: "https://turso.tech/_next/static/media/turso-logo-white.74dcdea3.svg",
      },
      {
        name: "Astro",
        icon: "https://astro.build/assets/press/astro-logo-light-gradient.png",
      },
      {
        name: "Google Antigravity",
        icon: "https://antigravity.google/assets/image/brand/antigravity_product_lockup_full_color_reverse.png"
      },
      {
        name: "Visual Studio Code",
        icon: "https://code.visualstudio.com/assets/branding/code-stable.png"
      },
    ],
  },
};

// #5755ff
