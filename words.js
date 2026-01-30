// Word list for Rock Carving Challenge
// Organized by difficulty categories

const WORD_LISTS = {
    easy: [
        // Simple shapes
        'STAR', 'HEART', 'MOON', 'SUN', 'TREE', 'HOUSE', 'FISH', 'BIRD', 'CAT', 'DOG',
        'APPLE', 'FLOWER', 'BOAT', 'CAR', 'KEY', 'CUP', 'HAT', 'BELL', 'BOOK', 'BALL',
        // Simple objects
        'PIZZA', 'CAKE', 'ICE CREAM', 'BANANA', 'ORANGE', 'CLOUD', 'RAIN', 'SNOW',
        'GIFT', 'CANDY', 'COOKIE', 'DONUT', 'EGG', 'LEAF', 'BONE', 'SOCK'
    ],
    
    medium: [
        // Animals
        'ELEPHANT', 'GIRAFFE', 'PENGUIN', 'DOLPHIN', 'BUTTERFLY', 'SPIDER', 'TURTLE',
        'OCTOPUS', 'KANGAROO', 'UNICORN', 'DRAGON', 'DINOSAUR', 'WHALE', 'SHARK',
        // Objects
        'GUITAR', 'PIANO', 'ROCKET', 'ROBOT', 'CASTLE', 'CROWN', 'SWORD', 'SHIELD',
        'ANCHOR', 'COMPASS', 'TELESCOPE', 'TROPHY', 'CAMERA', 'UMBRELLA', 'BICYCLE',
        // Nature
        'MOUNTAIN', 'VOLCANO', 'WATERFALL', 'RAINBOW', 'LIGHTNING', 'TORNADO',
        'CACTUS', 'MUSHROOM', 'ISLAND', 'PALM TREE'
    ],
    
    hard: [
        // Complex scenes/concepts
        'ASTRONAUT', 'MERMAID', 'SUPERHERO', 'PIRATE SHIP', 'TREASURE MAP',
        'LIGHTHOUSE', 'WINDMILL', 'ROLLERCOASTER', 'FERRIS WHEEL', 'HOT AIR BALLOON',
        // Abstract concepts
        'MUSIC', 'LOVE', 'TIME', 'DREAM', 'FREEDOM', 'MAGIC', 'PEACE',
        // Challenging objects
        'SKYSCRAPER', 'HELICOPTER', 'SUBMARINE', 'SPACESHIP', 'MOTORCYCLE',
        'SAXOPHONE', 'CHANDELIER', 'GRANDFATHER CLOCK', 'STATUE OF LIBERTY'
    ]
};

// Get all words flattened
const ALL_WORDS = [
    ...WORD_LISTS.easy,
    ...WORD_LISTS.medium,
    ...WORD_LISTS.hard
];

// Function to get a random word
function getRandomWord(difficulty = null) {
    let wordList;
    
    if (difficulty && WORD_LISTS[difficulty]) {
        wordList = WORD_LISTS[difficulty];
    } else {
        wordList = ALL_WORDS;
    }
    
    const randomIndex = Math.floor(Math.random() * wordList.length);
    return wordList[randomIndex];
}

// Export for use
window.WORD_LISTS = WORD_LISTS;
window.ALL_WORDS = ALL_WORDS;
window.getRandomWord = getRandomWord;
