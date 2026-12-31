// Everything the guide says. A part belongs to one place in the app and each of its steps to one thing there: `at` is
// that thing's data-guide name and `side` where the bubble goes. A step is left out while its thing isn't on the page,
// such as a button that only owners have, and a part while its `place` isn't.
// When the page has several parts, the last one in this list comes first, because someone just opened it.
export const PARTS = [
  {
    place: 'home',
    steps: [
      {
        at: 'boxes', side: 'bottom', title: 'This is your Home',
        text: 'Click a box to see who and what you can reach. Home, in the bar at the left edge, always brings you back here.',
      },
      {
        at: 'cards', side: 'bottom', title: 'This is your Home',
        text: 'Shortcuts to your projects and your chats. Home, in the bar at the left edge, always brings you back here.',
      },
      {
        at: 'new-group', side: 'right', title: 'New group',
        text: 'Use it to talk with several people at once. To open this bar, move the mouse to the left edge of the window.',
      },
      {
        at: 'sections', side: 'right', title: 'Choose what you see',
        text: 'Click one of these four to see only those chats. Home brings all of them back.',
      },
      { at: 'search', side: 'right', title: 'Search', text: 'Use it to find a chat, or to write to one person.' },
      {
        at: 'chats', side: 'right', title: 'Your chats',
        text: 'The newest is on top. A blue number means unread messages, an @ means someone called you or replied to you.',
      },
      {
        at: 'help', side: 'bottom', title: 'Need help again?',
        text: 'Click ? on any page to see its guide. The button beside it changes between light and dark.',
      },
    ],
  },
  {
    steps: [
      {
        at: 'project', side: 'bottom', title: 'Your projects',
        text: 'Click a name to read about the project and see all its chats. If you only want to start a chat, New group is quicker.',
      },
      {
        at: 'no-project', side: 'bottom', title: 'Your projects',
        text: 'Projects you are added to appear here, with all their chats. To talk with people now, use New group.',
      },
    ],
  },
  {
    steps: [
      {
        at: 'company-chat', side: 'bottom', title: 'Company chat',
        text: 'Only for people from your company. Tick the chat to see its details, or create it if there is none yet.',
      },
      {
        at: 'project-relationships', side: 'bottom', title: 'Relationships',
        text: 'Chats about this project with other companies. Only an owner can start one.',
      },
    ],
  },
  {
    steps: [
      { at: 'new-relationship', side: 'bottom', title: 'New relationship', text: 'Use it to invite other companies into one shared chat.' },
      { at: 'waiting', side: 'bottom', title: 'Waiting for your answer', text: 'Other companies wait here until you answer them.' },
      {
        at: 'open-relationship', side: 'bottom', title: 'Open chat',
        text: 'Use it to work together, and to change the people, companies or name.',
      },
    ],
  },
  {
    steps: [{
      at: 'options', side: 'bottom', title: 'Who is the chat for?',
      list: [
        ['Coworkers', 'people you pick yourself'],
        ['Team', 'everyone in a team'],
        ['Project', 'everyone on a project'],
        ['Relationship', 'other companies'],
      ],
    }],
  },
  {
    place: 'panel',
    steps: [
      { at: 'tick', side: 'bottom', title: 'A box to tick', text: 'This chat already exists. Tick it to see its details, then open it.' },
      { at: 'plus', side: 'bottom', title: 'A box with a plus', text: 'There is no chat yet. Click it to create one.' },
      { at: 'add', side: 'bottom', title: 'Something new', text: 'Use it to invite one or more companies into one shared chat.' },
    ],
  },
  {
    steps: [
      {
        at: 'people', side: 'bottom', title: 'Who joins',
        text: 'Tick who should be in the chat and untick who shouldn’t. Everyone ticks all of them.',
      },
      {
        at: 'create', side: 'top', title: 'Create group',
        text: 'It works once there is a name, a purpose and at least two other people.',
      },
    ],
  },
  {
    steps: [
      {
        at: 'companies', side: 'bottom', title: 'Which companies?',
        text: 'Tick one or more. Each owner gets an invitation and picks their own people.',
      },
      { at: 'our-people', side: 'bottom', title: 'Your people', text: 'Tick who joins from your company.' },
    ],
  },
  {
    // `wait`: the page isn't moved to it. The bubble comes once the button is in view.
    steps: [{
      at: 'resolve', wait: true, side: 'bottom', title: 'Mark as resolved',
      text: 'Click it when the problem is solved. Everyone in the chat sees that.',
    }],
  },
  {
    place: 'write',
    steps: [
      { at: 'write', side: 'top', title: 'Write a message', text: 'Press Enter to send it. In a group, type @ to call someone.' },
      {
        at: 'kind', side: 'top', title: 'Kind of message',
        text: 'Keep Normal for everyday talk. Choose Issue, Error or Suggestion so that it stands out and is easy to find later.',
      },
      {
        at: 'attach', side: 'top', title: 'Files and Folder',
        text: 'Use Files for single files and Folder for a whole folder. A file can have up to 25 MB.',
      },
      {
        at: 'messages', side: 'inside', title: 'Answer a message',
        text: 'Point at a message and click the arrow beside it to reply to exactly that one.',
      },
      {
        at: 'details', side: 'bottom', title: 'More about this chat',
        text: 'Click it to see who is in the chat and what was shared, or to show only some of the messages.',
      },
      { at: 'show', side: 'left', title: 'Show', text: 'Use it to see only issues, errors or suggestions.' },
      {
        at: 'panel-buttons', side: 'left', title: 'Members, Files and links',
        text: 'Open them to see who is in this chat and what was shared in it.',
      },
    ],
  },
  {
    steps: [
      { at: 'manage-members', side: 'left', title: 'Manage members', text: 'Use it to add or remove people.' },
      {
        at: 'permissions', side: 'left', title: 'Permissions',
        text: 'Choose whether this company may add others directly, and which files it may delete.',
      },
      {
        at: 'add-company', side: 'left', title: 'One more company',
        text: 'Use it to bring another company into this chat. Its owner has to accept first.',
      },
    ],
  },
  {
    steps: [
      { at: 'files-scope', side: 'left', title: 'Where to look', text: 'Only in this chat, or in all your chats at once.' },
      { at: 'files-search', side: 'left', title: 'Find something', text: 'Type a name, a person or a format such as pdf.' },
    ],
  },
  {
    steps: [{ at: 'show-in-chat', side: 'bottom', title: 'Show in chat', text: 'Takes you to the message this file came with.' }],
  },
];
