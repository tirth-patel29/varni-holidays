export interface TeamMember {
  id: string;
  name: string;
  initials: string;
  designation: string;
  introduction: string;
  expertise: string;
  favouriteDestination: string;
  quote: string;
  accentIcon: 'flight_takeoff' | 'explore';
}

/**
 * Easy-to-extend team roster displayed in the About Us "Meet Our Team" section.
 * Add new TeamMember objects here when new specialists join Varni Holidays.
 */
export const TEAM_MEMBERS: TeamMember[] = [
  {
    id: 'hitenkumar-patel',
    name: 'Mr. Hitenkumar Patel',
    initials: 'HP',
    designation: 'Ticketing Executive',
    introduction:
      'Specializes in flight reservations and transforming complex connections into smooth, hassle-free journeys for travellers.',
    expertise:
      'Provides precise and accurate travel information, handles complex flight arrangements and focuses on seamless operations and customer satisfaction.',
    favouriteDestination: 'Paris, France',
    quote: 'Smooth, stress-free journeys for every traveller.',
    accentIcon: 'flight_takeoff',
  },
  {
    id: 'khyati-brahmbhatt',
    name: 'Mrs. Khyati Prakash Brahmbhatt',
    initials: 'KB',
    designation: 'Travel Coordinator',
    introduction:
      'Responsible for the meticulous planning, coordination and execution of travel itineraries and logistics for both group and individual travellers.',
    expertise:
      'Specializes in end-to-end travel coordination and seamless itinerary management, including multi-destination planning and securing competitive rates.',
    favouriteDestination: 'Santorini, Greece',
    quote: 'Exceptional Service, Unforgettable Journeys.',
    accentIcon: 'explore',
  },
];
