// Built-in content: sections, colours, basic recipes and checklists for things that repeat.
'use strict';
window.D = {
  SECTIONS: [
    { id: 'today', label: 'Today', ic: 'home', c: 'var(--acc)', grp: 'Every day', fixed: true },
    { id: 'plans', label: 'Plans & calendar', ic: 'calendar', c: '#2f6fed', grp: 'Every day' },
    { id: 'lists', label: 'Lists', ic: 'list', c: '#f08c2e', grp: 'Every day' },
    { id: 'routines', label: 'Routines & habits', ic: 'repeat', c: '#0f9d8a', grp: 'Every day' },
    { id: 'notes', label: 'Notes', ic: 'note', c: '#7c5ce6', grp: 'Every day' },
    { id: 'money', label: 'Expenses', ic: 'wallet', c: '#2e9e5b', grp: 'Home' },
    { id: 'menu', label: 'Weekly menu', ic: 'utensils', c: '#e5534b', grp: 'Home' },
    { id: 'food', label: 'Food ideas', ic: 'bulb', c: '#e8930c', grp: 'Home' },
    { id: 'checklists', label: 'Checklists', ic: 'checklist', c: '#3a86c8', grp: 'Home' },
    { id: 'stickers', label: 'Sticker pack', ic: 'star', c: '#d6458f', grp: 'Make & print' },
    { id: 'print', label: 'Print templates', ic: 'print', c: '#0f9d8a', grp: 'Make & print' },
    { id: 'tables', label: 'Tables (Excel/Sheets)', ic: 'table', c: '#2e9e5b', grp: 'Make & print' },
    { id: 'people', label: 'People & sharing', ic: 'share', c: '#2f6fed', grp: 'You', fixed: true },
    { id: 'settings', label: 'Settings', ic: 'gear', c: '#5b6578', grp: 'You', fixed: true },
    { id: 'guide', label: 'Welcome guide', ic: 'help', c: '#e8930c', grp: 'You', fixed: true }
  ],
  COLORS: ['#2f6fed', '#0f9d8a', '#2e9e5b', '#e8930c', '#e5534b', '#7c5ce6', '#d6458f', '#475569'],
  // Common currencies first; every other world currency follows (see currencyOptions in views-more.js).
  CURRENCIES: ['EUR', 'CZK', 'USD', 'GBP', 'BRL', 'CHF', 'PLN', 'HUF', 'RON', 'SEK', 'NOK', 'DKK', 'CAD', 'AUD', 'JPY', 'AOA', 'MZN', 'CVE', 'MXN', 'INR'],
  // App styles: [id, name, main colour, second colour, background, dark?]. 'classic' = the paper look.
  SKINS: [['classic', 'Classic', '#2f6fed', '#e8930c', '#f3f5f9', false], ['neon', 'Neon', '#22e4ff', '#b44dff', '#070b1a', true], ['aurora', 'Aurora', '#3dffc5', '#8a5cff', '#04121a', true],
    ['synthwave', 'Synthwave', '#ff3cac', '#2b86ff', '#12001f', true], ['solar', 'Solar', '#ffb347', '#ff4f6d', '#140a05', true], ['matrix', 'Matrix', '#00ff88', '#00b85c', '#010603', true],
    ['frost', 'Frost', '#2f6fed', '#7c5ce6', '#e9f0ff', false], ['graphite', 'Graphite', '#e6e6ea', '#8d8d98', '#0b0b0d', true]],
  CATEGORIES: ['Groceries', 'Home', 'Bills', 'Transport', 'Health', 'Kids & school', 'Eating out', 'Leisure', 'Clothes', 'Gifts', 'Other'],
  INCOME_CATS: ['Salary', 'Extra', 'Refund', 'Other income'],

  RECIPES: [
    { id: 'r-omelette', name: 'Cheese & herb omelette', time: 10, serves: 1, tags: ['quick', 'vegetarian'], ing: ['3 eggs', '30 g grated cheese', 'Handful of parsley or chives', 'Knob of butter', 'Salt and pepper'], steps: ['Beat the eggs with salt, pepper and chopped herbs.', 'Melt butter in a non-stick pan over medium heat.', 'Pour in the eggs, stir gently, then let them set.', 'Add cheese, fold in half and slide onto a plate.'] },
    { id: 'r-tomato-pasta', name: 'Pasta with tomato sauce', time: 20, serves: 4, tags: ['quick', 'vegetarian', 'kids'], ing: ['400 g pasta', '1 tin chopped tomatoes (400 g)', '2 garlic cloves', '2 tbsp olive oil', 'Basil or oregano', 'Grated cheese to serve'], steps: ['Cook the pasta in salted boiling water.', 'Fry sliced garlic in olive oil for 1 minute.', 'Add tomatoes, herbs, salt; simmer 10 minutes.', 'Toss with drained pasta and serve with cheese.'] },
    { id: 'r-caldo-verde', name: 'Caldo verde', time: 35, serves: 4, tags: ['soup', 'portuguese'], ing: ['4 potatoes', '1 onion', '2 garlic cloves', '200 g finely shredded kale (couve galega)', '1 chouriço', 'Olive oil', 'Salt'], steps: ['Boil potatoes, onion and garlic in 1.5 L salted water for 20 min.', 'Blend until smooth.', 'Add the kale and cook 5 minutes, uncovered.', 'Serve with a slice of chouriço and a drizzle of olive oil.'] },
    { id: 'r-bras', name: 'Bacalhau à Brás', time: 30, serves: 4, tags: ['portuguese', 'fish'], ing: ['400 g soaked, shredded salt cod', '300 g matchstick fried potatoes', '2 onions, thinly sliced', '6 eggs', 'Olive oil', 'Black olives and parsley'], steps: ['Soften the onions in olive oil.', 'Add the cod and cook 5 minutes.', 'Stir in the potatoes, then the beaten eggs, off the heat if needed.', 'Keep it creamy; finish with olives and parsley.'] },
    { id: 'r-chicken-rice', name: 'One-pan chicken & rice', time: 40, serves: 4, tags: ['one pan', 'kids'], ing: ['600 g chicken thighs', '300 g rice', '1 onion', '1 pepper', '2 tsp paprika', '750 ml stock'], steps: ['Brown the seasoned chicken; set aside.', 'Soften onion and pepper in the same pan.', 'Stir in rice and paprika, add stock and the chicken.', 'Cover and cook 20 minutes on low until the rice is tender.'] },
    { id: 'r-veg-soup', name: 'Vegetable soup', time: 35, serves: 6, tags: ['soup', 'vegetarian', 'batch'], ing: ['2 carrots', '1 courgette', '2 potatoes', '1 onion', '1 leek', 'Olive oil', 'Salt'], steps: ['Chop everything roughly.', 'Cover with water, salt and boil 25 minutes.', 'Blend, add olive oil and adjust salt.', 'Freezes well in portions.'] },
    { id: 'r-tuna-salad', name: 'Tuna & chickpea salad', time: 10, serves: 2, tags: ['quick', 'no cooking'], ing: ['1 tin tuna', '1 tin chickpeas', '1 red onion', '1 tomato', 'Parsley', 'Olive oil and vinegar'], steps: ['Drain tuna and chickpeas.', 'Chop onion, tomato and parsley.', 'Mix everything with oil, vinegar, salt and pepper.'] },
    { id: 'r-curry', name: 'Chickpea & spinach curry', time: 25, serves: 4, tags: ['vegetarian', 'one pan'], ing: ['2 tins chickpeas', '1 tin coconut milk', '2 tbsp curry paste', '1 onion', '150 g spinach', 'Rice to serve'], steps: ['Soften onion, add curry paste for 1 minute.', 'Add chickpeas and coconut milk; simmer 10 minutes.', 'Stir in spinach until wilted.', 'Serve with rice.'] },
    { id: 'r-salmon', name: 'Baked salmon & potatoes', time: 35, serves: 2, tags: ['fish', 'oven'], ing: ['2 salmon fillets', '500 g small potatoes', '1 lemon', 'Olive oil', 'Dill or parsley'], steps: ['Roast halved potatoes with oil and salt at 200 °C for 20 min.', 'Add salmon with lemon slices on top.', 'Bake 12–15 minutes more.', 'Finish with herbs.'] },
    { id: 'r-fried-rice', name: 'Leftover fried rice', time: 15, serves: 2, tags: ['quick', 'leftovers'], ing: ['300 g cooked cold rice', '2 eggs', '1 cup frozen peas & carrots', '2 spring onions', '2 tbsp soy sauce'], steps: ['Scramble eggs in a hot pan; set aside.', 'Fry vegetables 2 minutes, add rice and fry until hot.', 'Add soy sauce, eggs and spring onions.'] },
    { id: 'r-quesadilla', name: 'Quesadillas', time: 15, serves: 2, tags: ['quick', 'kids'], ing: ['4 tortillas', '150 g grated cheese', '1 tin beans or leftover chicken', 'Sweetcorn', 'Salsa to serve'], steps: ['Fill half of each tortilla, fold over.', 'Toast in a dry pan 2–3 minutes per side.', 'Cut into wedges and serve with salsa.'] },
    { id: 'r-lentils', name: 'Lentil stew', time: 40, serves: 4, tags: ['vegetarian', 'batch'], ing: ['250 g brown lentils', '1 onion', '2 carrots', '2 garlic cloves', '1 tin tomatoes', '1 tsp cumin', 'Bay leaf'], steps: ['Soften onion, carrots and garlic.', 'Add lentils, tomatoes, spices and 1 L water.', 'Simmer 30 minutes until tender.', 'Season and serve with bread or rice.'] },
    { id: 'r-pancakes', name: 'Easy pancakes', time: 20, serves: 4, tags: ['breakfast', 'kids'], ing: ['200 g flour', '2 eggs', '300 ml milk', '1 tbsp sugar', '2 tsp baking powder', 'Butter for the pan'], steps: ['Whisk everything into a smooth batter.', 'Cook small ladles in a buttered pan until bubbles form.', 'Flip and cook 1 minute more.'] },
    { id: 'r-stirfry', name: 'Veggie noodle stir-fry', time: 20, serves: 2, tags: ['quick', 'vegetarian'], ing: ['200 g noodles', '1 pepper', '1 carrot', 'Handful of broccoli', '2 tbsp soy sauce', '1 tbsp honey', 'Ginger and garlic'], steps: ['Cook noodles and drain.', 'Stir-fry vegetables on high heat 4 minutes.', 'Add ginger, garlic, soy and honey.', 'Toss with the noodles.'] },
    { id: 'r-bitoque', name: 'Bitoque (steak & egg)', time: 20, serves: 2, tags: ['portuguese'], ing: ['2 thin beef steaks', '2 eggs', '2 garlic cloves', 'Bay leaf', 'Fries and rice to serve', 'Splash of beer or water'], steps: ['Season steaks with garlic, salt and bay leaf.', 'Sear 1–2 minutes per side; deglaze with beer.', 'Fry the eggs.', 'Serve steak with an egg on top, fries and rice.'] }
  ],

  CHECKLISTS: [
    { id: 'moving', name: 'Moving house', groups: [
      ['8 weeks before', ['Set the moving date', 'Get quotes from movers or book a van', 'Sort and donate what you won\'t take', 'Collect boxes, tape and markers']],
      ['4 weeks before', ['Change address: bank, work, school, doctor', 'Arrange internet at the new home', 'Book time off work for moving day', 'Use up food in the freezer']],
      ['1 week before', ['Pack room by room and label boxes', 'Read electricity, water and gas meters', 'Pack an "open first" box', 'Confirm the movers']],
      ['Moving day', ['Photograph meter readings', 'Check every cupboard and drawer', 'Hand over keys', 'Make beds first at the new home']]
    ] },
    { id: 'travel', name: 'Travelling', groups: [
      ['Documents', ['ID card / passport (check expiry)', 'Tickets and booking confirmations', 'Travel insurance and health card', 'Driving licence', 'Some cash in local currency']],
      ['Bag', ['Phone charger and power bank', 'Plug adapter', 'Medicines', 'Toiletries', 'Sunglasses', 'Change of clothes in hand luggage']],
      ['Before leaving home', ['Water the plants', 'Empty the fridge of perishables', 'Take out the rubbish', 'Unplug appliances', 'Lock windows and doors', 'Tell a neighbour']]
    ] },
    { id: 'school', name: 'Start of the school year', groups: [
      ['Paperwork', ['Enrolment confirmed', 'Class timetable saved', 'Health and vaccination records up to date', 'School contacts in phone']],
      ['Material', ['Books ordered or collected', 'Notebooks and folders', 'Pencil case: pens, pencils, eraser, ruler', 'Name labels on everything', 'Sports kit', 'Backpack and lunch box']],
      ['Routine', ['Earlier bedtime the week before', 'Plan the morning route', 'After-school activities booked', 'Weekly lunch plan']]
    ] },
    { id: 'party', name: 'Celebration at home', groups: [
      ['Two weeks before', ['Pick date and guest list', 'Send invitations', 'Plan the menu', 'Ask about allergies']],
      ['A few days before', ['Shopping list done', 'Drinks and ice', 'Plates, cups, napkins', 'Decorations and candles', 'Music playlist']],
      ['On the day', ['Clean bathroom and set out towels', 'Space for coats', 'Cake and candles (matches!)', 'Take photos', 'Rubbish bags ready']]
    ] }
  ]
};
