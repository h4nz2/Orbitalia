/**
 * The project's own lint rules, taken from `agent-os/standards/`: what a selector or an import
 * ban can hold. eslint.config.js turns them on with `projectRuleBlocks()`, and
 * projectRules.test.ts shows that each of them fires. Each rule says where it holds, which
 * files its standard excepts, and what to do instead.
 *
 * They go through three of ESLint's rules (`no-restricted-syntax`, `-imports`, `-globals`),
 * and for one file only the last block that sets such a rule counts. So a `no-restricted-…` entry
 * goes here and nowhere else: `projectRuleBlocks()` gives every folder and file all of its
 * entries at once. A rule that came in with reports in the baseline is reported under its own
 * name instead (`ownName`, see `projectPlugin`).
 */

/** @typedef {"code" | "tests"} Kind `*.test.ts`, or everything else. */

/**
 * @typedef {object} ProjectRule
 * @property {string[]} standards The files of agent-os/standards it comes from; they end the message.
 * @property {string} message What to do instead.
 * @property {string[]} files Where it holds: folders (ending in "/") and files. In a file's path
 *   a "*" stands for one folder.
 * @property {string[]} [except] The folders and files inside `files` that the standard excepts.
 * @property {Kind[]} [kinds] Left out: the code without its unit tests.
 * @property {string[]} [syntax] Selectors (https://eslint.org/docs/latest/extend/selectors). In
 *   a regex a slash is \\u002F. An `import()` needs a selector: `imports` does not see it.
 * @property {({ name: string } | { regex: string })[]} [imports] Entries of no-restricted-imports.
 * @property {string[]} [globals] Names of globals, also as a property of `window`.
 * @property {boolean} [ownName] Reported as `orbitalia/<its name>`, not as `no-restricted-syntax`:
 *   for a rule with reports in eslint-suppressions.json. Selectors only.
 */

const APP = "src/"
const FEATURES = "src/features/"
const SCENE = "src/features/solarSystem/"

/** The folders of the solar system that hold nothing drawn inside the Canvas. */
const HUD = [
	"back",
	"birthday",
	"dock",
	"photos",
	"postcard",
	"present",
	"quickLook",
	"sheet",
	"skyTonight",
	"tours",
	"ui",
	"walk",
].map((folder) => `${SCENE}${folder}/`)

/** @type {Kind[]} */
const TESTS = ["tests"]
/** @type {Kind[]} */
const CODE_AND_TESTS = ["code", "tests"]

const READS_A_CLOCK = [
	"CallExpression[callee.object.name=/^(Date|performance)$/][callee.property.name='now']",
	"NewExpression[callee.name='Date'][arguments.length=0]",
]

/** An `Intl` formatter, or `toLocaleString()` and its two sisters, of a number or a date. */
const FORMATS = [
	"NewExpression[callee.object.name='Intl']",
	"CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]",
]

/** Mantine's controls and texts, and the app's own link, that hand `title` on to their element. */
const PASSES_TITLE_ON =
	"ActionIcon|Anchor|AnchorLink|Avatar|Badge|Box|Button|Card|Checkbox|Chip|CloseButton|Group|Image|Kbd|Link|NumberInput|Paper|Radio|SegmentedControl|Select|Slider|Stack|Switch|Text|TextInput|Textarea|Title|UnstyledButton"

/** A loop, as a statement or as `forEach`. */
const LOOP =
	":matches(ForOfStatement, ForInStatement, ForStatement, WhileStatement, DoWhileStatement, CallExpression[callee.property.name='forEach'])"
/** it(…), it.fails(…) and it.each(…)(…). */
const IT =
	"CallExpression:matches([callee.name='it'], [callee.object.name='it'], [callee.callee.object.name='it'])"
const EXPECT_WITHOUT_MESSAGE =
	"CallExpression[callee.name='expect'][arguments.length=1]"

/** @type {Record<string, ProjectRule>} */
export const PROJECT_RULES = {
	// --- data/static-data ---------------------------------------------------
	"dictionary-source": {
		standards: ["data/static-data"],
		message:
			"Get dictionary entries from @/data/solarDictionary: in src only that module reads data/ourDB.json.",
		files: [APP],
		// "In src, only src/data/solarDictionary.ts imports data/ourDB.json"
		except: ["src/data/solarDictionary.ts"],
		imports: [{ regex: "/ourDB\\.json$" }],
		syntax: ["ImportExpression[source.value=/\\u002FourDB\\.json$/]"],
	},
	"data-through-lookups": {
		standards: ["data/static-data"],
		message:
			"Get bodies, belts and image credits from @/data (bodyById, getBody, moonsOf, belts, creditById, …), not from the JSON.",
		files: [APP],
		// "App code gets [them] from @/data": the folder that hands them out
		except: ["src/data/"],
		imports: [{ regex: "(^|/)data/(bodies|belts|credits)\\.json$" }],
		syntax: [
			"ImportExpression[source.value=/\\u002Fdata\\u002F(bodies|belts|credits)\\.json$/]",
		],
	},

	// --- frontend/components ------------------------------------------------
	"function-components": {
		standards: ["frontend/components"],
		message: "Write the component as a function, not as a class.",
		files: [APP],
		syntax: [
			":matches(ClassDeclaration, ClassExpression)[superClass.name=/^(Pure)?Component$/]",
			":matches(ClassDeclaration, ClassExpression)[superClass.property.name=/^(Pure)?Component$/]",
		],
	},
	"css-modules": {
		standards: ["frontend/components"],
		message:
			'Style with a CSS module (import classes from "./X.module.css") or Mantine style props: no emotion, no createStyles, no sx.',
		files: [APP],
		imports: [
			{ regex: "^@(emotion|mantine/emotion)(/|$)" },
			{ name: "@mantine/core", importNames: ["createStyles"] },
		],
		syntax: ["JSXAttribute[name.name='sx']"],
	},
	"dark-only": {
		standards: ["frontend/components"],
		message:
			"Style for the dark scheme alone: the app has no light scheme and no switch.",
		files: [APP],
		imports: [
			{
				name: "@mantine/core",
				importNames: ["useComputedColorScheme", "useMantineColorScheme"],
			},
			{ name: "@mantine/hooks", importNames: ["useColorScheme"] },
		],
	},
	"chosen-libraries": {
		standards: ["frontend/components"],
		message:
			"Use what the app has: icons from @tabler/icons-react, scripted animation with gsap, shared state with zustand.",
		files: [APP],
		imports: [
			{ regex: "^(react-icons|lucide-react)(/|$)" },
			{ regex: "^(framer-motion|motion|@react-spring|react-spring)(/|$)" },
			{
				regex:
					"^(redux|react-redux|@reduxjs/toolkit|jotai|recoil|mobx|valtio)(/|$)",
			},
		],
	},
	"asset-url": {
		standards: ["frontend/components"],
		message:
			"Put the path through assetUrl() (@/utils/assetUrl): a raw /assets/… breaks when the app is served from a sub path.",
		files: [APP],
		syntax: [
			"Literal[value=/^\\u002Fassets\\u002F/]:not(CallExpression[callee.name='assetUrl'] > Literal)",
			"Literal[value=/url\\([\"']?\\u002F?assets\\u002F/]",
			"TemplateElement[value.raw=/(^|[(\"'])\\u002Fassets\\u002F/]:not(CallExpression[callee.name='assetUrl'] > TemplateLiteral > TemplateElement)",
		],
	},

	// --- frontend/hints -----------------------------------------------------
	"no-title-attribute": {
		standards: ["frontend/hints"],
		message:
			"Say it in a hint instead of a title: <Hint text={t(…)}> from @/primitives/hint around the control.",
		files: [APP],
		syntax: [
			`JSXOpeningElement[name.name=/^([a-z][a-z0-9]*|${PASSES_TITLE_ON})$/]:not([name.name='iframe']) > JSXAttribute[name.name='title']`,
		],
	},
	"no-tooltip": {
		standards: ["frontend/hints"],
		message:
			'Explain the control with <Hint text={t(…)}> from @/primitives/hint. A Tooltip is only for a share button\'s "Link copied".',
		files: [APP],
		// "The one use left for a Tooltip is a share button's …"
		except: [`${SCENE}events/EventCard.tsx`, `${SCENE}tours/TourCard.tsx`],
		imports: [{ name: "@mantine/core", importNames: ["Tooltip"] }],
	},
	"disabled-reason": {
		standards: ["frontend/hints"],
		message:
			"Give the <Hint> a reason while the control is disabled, saying what to turn on first.",
		files: [APP],
		syntax: [
			"JSXElement[openingElement.name.name='Hint']:not(:has(JSXAttribute[name.name='reason'])) JSXAttribute[name.name='disabled']",
		],
	},
	"hint-outside": {
		standards: ["frontend/hints"],
		message:
			"Put the <Hint> around the whole Popover or Menu, not around its target inside.",
		files: [APP],
		syntax: [
			"JSXElement[openingElement.name.property.name='Target'] JSXElement[openingElement.name.name='Hint']",
		],
	},

	// --- frontend/i18n ------------------------------------------------------
	"no-literal-text": {
		standards: ["frontend/i18n"],
		message:
			"Take the words from useI18n().t, with a key in every locale's ui.json.",
		files: [APP],
		syntax: [
			"JSXText[value=/\\p{L}/u]",
			":matches(JSXElement, JSXFragment) > JSXExpressionContainer > Literal[value=/\\p{L}/u]",
			"JSXAttribute[name.name=/^(aria-label|placeholder|alt)$/] > Literal[value=/\\p{L}/u]",
			"JSXAttribute[name.name=/^(aria-label|placeholder|alt)$/] > JSXExpressionContainer > Literal[value=/\\p{L}/u]",
		],
	},
	"format-locale": {
		standards: ["frontend/i18n"],
		message:
			"Format through the I18n object (number, quantity, significant, dateTimeUTC), or give the Intl formatter i18n.formatLocale.",
		files: [APP],
		syntax: [
			`:matches(${FORMATS.join(", ")})[arguments.length=0]`,
			`:matches(${FORMATS.join(", ")}) > Literal.arguments:first-child`,
			`:matches(${FORMATS.join(", ")}) > Identifier[name='undefined'].arguments:first-child`,
		],
	},
	"body-names": {
		standards: ["frontend/i18n"],
		message:
			"Get the name from bodyName(id, chain) or useBodyName() (@/i18n/bodies): body.name is the catalogue's English.",
		files: [APP],
		syntax: [
			"MemberExpression[object.name=/^(body|parent|planet|moon)$/][property.name='name']",
			"MemberExpression[object.callee.name='getBody'][property.name='name']",
		],
	},
	"bodies-outside-barrel": {
		standards: ["frontend/i18n"],
		message:
			"Import it from @/i18n/bodies where it is used: in the barrel it pulls the body data into the first chunk.",
		files: ["src/i18n/index.ts"],
		syntax: [
			":matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration)[source.value=/\\u002Fbodies$/]",
		],
	},
	"language-stays-out-of-links": {
		standards: ["frontend/i18n"],
		message:
			"Leave lang and reading out: they are the root route's, and a Link or navigate keeps them by itself.",
		files: [FEATURES],
		syntax: [
			"JSXAttribute[name.name='search'] Property[key.name=/^(lang|reading)$/]",
			"CallExpression[callee.name='navigate'] Property[key.name=/^(lang|reading)$/]",
			"CallExpression[callee.property.name='navigate'] Property[key.name=/^(lang|reading)$/]",
		],
	},

	// --- frontend/phones-and-touch, frontend/quiet-hud ----------------------
	"free-area-writers": {
		standards: ["frontend/phones-and-touch", "scene/camera-ownership"],
		message:
			"Only what covers the screen writes the free area (dock/FreeArea.tsx, sheet/Sheet.tsx): read it with useFreeAreaStore.",
		files: [APP],
		// "Only the sheet and dock/FreeArea.tsx write useFreeAreaStore", and the store itself
		except: [
			"src/store/freeArea.ts",
			`${SCENE}dock/FreeArea.tsx`,
			`${SCENE}sheet/Sheet.tsx`,
		],
		syntax: [
			"MemberExpression[property.name='setArea']",
			"MemberExpression[object.name='useFreeAreaStore'][property.name='setState']",
		],
	},
	"no-sim-frame-in-hud": {
		standards: ["frontend/quiet-hud"],
		message:
			"Subscribe to a store with a selector: the SimFrame is for what is drawn inside the Canvas.",
		files: HUD,
		imports: [
			{
				regex: "(^|/)simFrame$",
				importNames: ["SimFrameContext", "useSimFrame"],
			},
		],
	},

	// --- frontend/routing-and-url -------------------------------------------
	"light-search-schemas": {
		standards: ["frontend/routing-and-url"],
		message:
			"Import only zod, types and other schema modules here: the route module is loaded eagerly.",
		files: ["src/features/*/search.ts", "src/i18n/search.ts"],
		imports: [
			{
				regex: "^(?!(zod|@/store/simSearch|.*/(search|schema))$)",
				allowTypeImports: true,
			},
		],
	},
	"url-numbers": {
		standards: ["frontend/routing-and-url", "state/stores"],
		message:
			"Read the number with z.preprocess(urlNumber, z.coerce.number()…): alone it turns a blank value into 0.",
		files: ["src/store/simSearch.ts"],
		syntax: [
			"MemberExpression[object.property.name='coerce'][property.name='number']:not(CallExpression[callee.property.name='preprocess'][arguments.0.name='urlNumber'] *)",
			"MemberExpression[object.name='z'][property.name='number']:not(CallExpression[callee.property.name='preprocess'][arguments.0.name='urlNumber'] *)",
		],
	},

	// --- scene/camera-ownership ---------------------------------------------
	"camera-controls": {
		standards: ["scene/camera-ownership"],
		message:
			"The camera has one owner (features/solarSystem/camera). Ask the store for a view instead: focus(id), overview(), goTo(view).",
		files: [SCENE],
		// "only camera/ imports drei's camera controls"
		except: [`${SCENE}camera/`],
		kinds: CODE_AND_TESTS,
		imports: [
			{
				name: "@react-three/drei",
				importNames: [
					"CameraControls",
					"CameraControlsImpl",
					"OrbitControls",
					"MapControls",
					"TrackballControls",
					"ArcballControls",
					"FlyControls",
					"FirstPersonControls",
					"PointerLockControls",
					"PresentationControls",
					"Bounds",
				],
			},
		],
	},
	"camera-writes": {
		standards: ["scene/camera-ownership"],
		message:
			"Only camera/ moves the camera and the origin. Ask the store for a view instead: setFocus(id), overview(), goTo(view).",
		files: [SCENE],
		// "Only camera/ writes the camera …"; simFrame.ts makes the frame, its origin included
		except: [`${SCENE}camera/`, `${SCENE}scene/simFrame.ts`],
		syntax: [
			"AssignmentExpression[left.object.name='camera']",
			"AssignmentExpression[left.object.property.name='camera']",
			"AssignmentExpression[left.object.object.name='camera']",
			"AssignmentExpression[left.object.object.property.name='camera']",
			"CallExpression[callee.object.name='camera'][callee.property.name=/^(set|clear|copy|apply|look|rotate|translate)/]",
			"CallExpression[callee.object.object.name='camera'][callee.property.name=/^(set|copy|add|sub|multiply|divide|lerp|slerp|apply|rotate|project|unproject)/]",
			"AssignmentExpression[left.property.name='originKm']",
			"AssignmentExpression[left.object.property.name='originKm']",
			"CallExpression[callee.object.property.name='originKm'][callee.property.name=/^(set|fill|copyWithin)$/]",
		],
	},
	"camera-rig-callbacks": {
		standards: ["scene/camera-ownership"],
		message:
			"This is the camera rig's callback. Ask the store for a view: setFocus(id), overview(), goTo(view), playSequence(…).",
		files: [FEATURES],
		// "the camera rig's callbacks; no feature calls them"
		except: [`${SCENE}camera/`],
		syntax: [
			"MemberExpression[property.name=/^(settle|userInput|publishShot|settleAt|setPanning|tickSequence)$/]",
			"ObjectPattern > Property[key.name=/^(settle|userInput|publishShot|settleAt|setPanning|tickSequence)$/]",
		],
	},
	"flight-writers": {
		standards: ["scene/camera-ownership"],
		message:
			"Only the camera's director writes the flight. Start one with setFocus(id), or a request with profile: FLIGHT_PROFILE.",
		files: [FEATURES],
		// "written only by the director"
		except: [`${SCENE}camera/`],
		syntax: [
			"MemberExpression[property.name=/^(depart|transitionStarted|arrive)$/]",
			"MemberExpression[object.name='useFlightStore'][property.name='setState']",
		],
	},
	"no-debug-handle": {
		standards: ["scene/camera-ownership"],
		message:
			"Use the stores: window.__orbitalia is for the console and the e2e tests.",
		files: [APP],
		// the module that puts the handle there
		except: [`${SCENE}camera/debugHandle.ts`],
		syntax: ["MemberExpression[property.name='__orbitalia']"],
	},

	// --- scene/render-loop --------------------------------------------------
	"frame-priority": {
		standards: ["scene/render-loop"],
		message:
			"Call useFrame without a priority and only read the SimFrame: the frame's order belongs to its named writers.",
		files: [APP],
		// "Frame order by useFrame priority: …"
		except: [
			`${SCENE}camera/CameraRig.tsx`,
			`${SCENE}frame/ReferenceFrameSync.tsx`,
			`${SCENE}scene/ScaleTransition.tsx`,
			`${SCENE}scene/SimClock.tsx`,
			`${SCENE}scene/SpinClock.tsx`,
			`${SCENE}spacecraft/SpacecraftScene.tsx`,
		],
		syntax: ["CallExpression[callee.name='useFrame'][arguments.length>1]"],
	},
	"frame-scale": {
		standards: ["scene/render-loop"],
		message:
			"Change the scale with useScaleStore's setPreset(id): scene/ScaleSync.tsx alone hands it to the SimFrame.",
		files: [APP],
		// "changes through setSimFrameScale, called by scene/ScaleSync.tsx only"
		except: [`${SCENE}scene/ScaleSync.tsx`, `${SCENE}scene/simFrame.ts`],
		syntax: [
			"AssignmentExpression[left.object.name='frame'][left.property.name='scale']",
			"AssignmentExpression[left.object.property.name='frame'][left.property.name='scale']",
			"CallExpression[callee.name='setSimFrameScale']",
		],
	},
	"raw-orbit-lines": {
		standards: ["scene/render-loop"],
		message:
			"Draw it as a raw <threeLine> with LineBasicMaterial, in a file that calls extend({ ThreeLine: Line }).",
		files: [APP],
		imports: [{ name: "@react-three/drei", importNames: ["Line"] }],
	},
	"no-lights": {
		standards: ["scene/render-loop"],
		message:
			"Light the body with the sunlit material (lighting/SunlitMaterial.tsx): the scene has no three.js lights.",
		files: [SCENE],
		// "The one exception is the spacecraft models' light in …"
		except: [`${SCENE}spacecraft/CraftModels.tsx`],
		syntax: [
			"JSXOpeningElement[name.name=/^(ambient|directional|hemisphere|point|rectArea|spot)Light$/]",
			"NewExpression[callee.name=/^(Ambient|Directional|Hemisphere|Point|RectArea|Spot)Light$/]",
			"NewExpression[callee.property.name=/^(Ambient|Directional|Hemisphere|Point|RectArea|Spot)Light$/]",
		],
	},

	// --- sim/pure-simulation ------------------------------------------------
	"sim-imports": {
		standards: ["sim/pure-simulation"],
		message:
			"Take it as an argument: src/sim imports no React, three.js, store or feature code, and only types from @/data.",
		files: ["src/sim/"],
		imports: [
			{
				regex: "^(react|react-dom|three|zustand)(/|$)|^@(react-three|mantine)/",
			},
			{
				regex:
					"^(@|\\.\\.|\\.\\./\\.\\.)/(features|hooks|i18n|primitives|providers|routes|store)(/|$)",
			},
			{
				regex: "^(@|\\.\\.|\\.\\./\\.\\.)/data(/|$)",
				allowTypeImports: true,
			},
		],
	},
	"sim-clock": {
		standards: ["sim/pure-simulation"],
		message:
			"Take the time as an argument: nothing in src/sim reads a clock, the caller passes performance.now() or a date in.",
		files: ["src/sim/"],
		syntax: READS_A_CLOCK,
	},
	"sim-test-helpers": {
		standards: ["sim/pure-simulation", "testing/unit-tests"],
		message:
			"src/sim/testing is for test files: put what the code needs into a module of src/sim.",
		files: [APP, "scripts/", "worker/"],
		// "imported by test files only", and by the helpers beside each other
		except: ["src/sim/testing/"],
		imports: [{ regex: "(^|/)testing(/|$)" }],
		syntax: ["ImportExpression[source.value=/(^|\\u002F)testing(\\u002F|$)/]"],
	},
	"no-preset-branches": {
		standards: ["sim/pure-simulation"],
		message:
			"Give the preset what sets it apart in SCALE_PRESETS and read that: a scale preset is data, never a code path.",
		files: [APP],
		syntax: [
			"BinaryExpression[operator=/^[!=]==?$/] > Literal[value=/^(trueScale|textbook|bigPlanets|everythingVisible|poster)$/]",
			"SwitchCase > Literal[value=/^(trueScale|textbook|bigPlanets|everythingVisible|poster)$/]",
		],
	},
	"curve-by-depth": {
		standards: ["sim/pure-simulation"],
		message:
			"Pick the curve by depth in the hierarchy (childDistanceCurve), never by the body's kind.",
		files: ["src/sim/scale.ts"],
		syntax: [
			"MemberExpression[property.name='kind']",
			"ObjectPattern > Property[key.name='kind']",
		],
	},

	// --- state/stores -------------------------------------------------------
	"store-selectors": {
		standards: ["state/stores"],
		message:
			"Subscribe with a selector (useSimStore((state) => state.paused)): a bare call renders at every change of the store.",
		files: [APP],
		syntax: [
			"CallExpression[callee.name=/^use[A-Z]\\w*Store$/][arguments.length=0]",
		],
	},
	"throttled-clock": {
		standards: ["state/stores", "frontend/quiet-hud"],
		message:
			"Read the clock with useThrottledSimTime(): simTimeJD changes every frame.",
		files: [APP],
		syntax: [
			"CallExpression[callee.name='useSimStore'] MemberExpression[property.name='simTimeJD']",
			"CallExpression[callee.name='useSimStore'] ObjectPattern > Property[key.name='simTimeJD']",
		],
	},
	"clock-actions": {
		standards: ["state/stores"],
		message:
			"Use the store's action (setTimeWarp, setPaused, togglePause, setSimTime, travelTo, setNow): setState leaves the clock's anchor behind.",
		files: [APP],
		syntax: [
			"CallExpression[callee.object.name='useSimStore'][callee.property.name='setState'] Property[key.name=/^(simTimeJD|timeWarp|paused|clock)$/]",
		],
	},
	"zod-alone": {
		standards: ["state/stores", "frontend/routing-and-url"],
		message:
			"Import nothing but zod here: simSearch.ts is loaded eagerly with the route tree.",
		files: ["src/store/simSearch.ts"],
		imports: [{ regex: "^(?!zod$)" }],
	},
	"url-sync-alone": {
		standards: ["state/stores"],
		message:
			"Change the store and let src/store/urlSync.ts write the view to the URL. To leave for another page, navigate({ to: … }).",
		files: [SCENE],
		// "Only the hunt writes a param of its own"
		except: [`${SCENE}hunt/Hunt.tsx`],
		syntax: [
			"CallExpression[callee.name='navigate'] > ObjectExpression.arguments:not(:has(> Property[key.name='to']))",
			"CallExpression[callee.property.name='navigate'] > ObjectExpression.arguments:not(:has(> Property[key.name='to']))",
			"CallExpression[callee.object.name='history'][callee.property.name=/^(push|replace)(State)?$/]",
			"CallExpression[callee.object.property.name='history'][callee.property.name=/^(push|replace)(State)?$/]",
		],
	},
	"guarded-storage": {
		standards: ["state/stores"],
		message:
			"Use readPreference and writePreference (@/i18n/storage) with an exported orbitalia.<name> key: they work with storage blocked.",
		files: [APP],
		// "readPreference and writePreference …, or a try/catch": the two stores that have one
		except: ["src/i18n/storage.ts", "src/store/hunt.ts", "src/store/sound.ts"],
		globals: ["localStorage", "sessionStorage"],
	},
	"language-switcher-keys": {
		standards: ["state/stores"],
		message:
			"Use setLocale and setReadingLevel of useI18n(): the language switcher alone writes these two keys.",
		files: [APP],
		// "written only by the language switcher", which is there
		except: ["src/i18n/"],
		imports: [
			{
				regex: "(^|/)i18n(/|$)",
				importNames: ["LOCALE_STORAGE_KEY", "READING_LEVEL_STORAGE_KEY"],
			},
		],
		syntax: ["Literal[value=/^orbitalia\\.(locale|readingLevel)$/]"],
	},

	// --- testing/e2e --------------------------------------------------------
	"playwright-with-placeholders": {
		standards: ["testing/e2e"],
		message:
			"Import test and expect from ./support/test, which answers NASA's and ESA's image servers with placeholders.",
		files: ["e2e/"],
		// no test may depend on NASA or ESA being up (docs/ARCHITECTURE.md, "Photographs")
		except: ["e2e/support/test.ts"],
		kinds: CODE_AND_TESTS,
		imports: [{ name: "@playwright/test", importNames: ["test", "expect"] }],
	},
	"no-class-locators": {
		standards: ["testing/e2e"],
		message:
			"Find it by role and accessible name, test id or a data- attribute, not by its CSS class.",
		files: ["e2e/"],
		syntax: [
			"CallExpression[callee.property.name='locator'] > Literal.arguments[value=/(^|[\\s>+~,(])\\.[a-z_]|\\[class/i]",
			"CallExpression[callee.property.name='locator'] > TemplateLiteral.arguments > TemplateElement[value.raw=/(^|[\\s>+~,(])\\.[a-z_]|\\[class/i]",
		],
	},
	"no-stored-screenshots": {
		standards: ["testing/e2e"],
		message:
			"Ask the page or the scene for what should be true (or read single pixels): no comparison with a stored screenshot.",
		files: ["e2e/"],
		syntax: [
			"MemberExpression[property.name=/^toHaveScreenshot$|^toMatch(Aria)?Snapshot$/]",
		],
	},

	// --- testing/unit-tests -------------------------------------------------
	"top-level-describe": {
		standards: ["testing/unit-tests"],
		message:
			'Put the file\'s tests in a top-level describe that names what is under test: describe("computePositions", () => { … }).',
		files: [APP, "e2e/", "scripts/", "worker/"],
		kinds: TESTS,
		// a statement of the file itself: describe(…), describe.skip(…) or describe.each(…)(…)
		syntax: [
			"Program:not(:has(> ExpressionStatement[expression.callee.name='describe'], > ExpressionStatement[expression.callee.object.name='describe'], > ExpressionStatement[expression.callee.callee.object.name='describe']))",
		],
	},
	"loop-expect-names-item": {
		standards: ["testing/unit-tests"],
		message:
			"Pass the item of the loop as the message, so that a failure says which one it was: expect(shown, id).toBe(true).",
		files: [APP, "e2e/", "scripts/", "worker/"],
		kinds: TESTS,
		// the tests that were there before the rule are in the baseline, which counts by name
		ownName: true,
		syntax: [
			// a loop inside a test; a loop around `it` does not count, its title names the item
			`${IT} ${LOOP} ${EXPECT_WITHOUT_MESSAGE}`,
			// a loop in a helper that the tests call
			`${LOOP} ${EXPECT_WITHOUT_MESSAGE}:not(${IT} CallExpression)`,
		],
	},
	"no-rendering-in-unit-tests": {
		standards: ["testing/unit-tests"],
		message:
			"Test the logic as a pure function and leave what a component renders to a Playwright spec: no rendering, no snapshots.",
		files: [APP, "e2e/", "scripts/", "worker/"],
		kinds: TESTS,
		imports: [
			{
				regex:
					"^(@testing-library/|react-dom/(client|server)|react-test-renderer)",
			},
		],
		syntax: [
			"MemberExpression[property.name=/^to(Match|ThrowErrorMatching)(Inline|File)?Snapshot$/]",
		],
	},
	"sim-tests-pass-the-instant": {
		standards: ["testing/unit-tests"],
		message:
			'Pass a fixed instant in: J2000_JD + n, or dateToJD(new Date("2026-09-25T12:00:00Z")).',
		files: ["src/sim/"],
		kinds: TESTS,
		syntax: READS_A_CLOCK,
	},
	"mock-single-exports": {
		standards: ["testing/unit-tests"],
		message:
			"Replace single exports only: vi.mock(path, async (importOriginal) => ({ ...(await importOriginal()), name: … })).",
		files: [APP, "e2e/", "scripts/", "worker/"],
		kinds: TESTS,
		syntax: [
			"CallExpression[callee.object.name='vi'][callee.property.name=/^(mock|doMock)$/]:not(:has(Identifier[name='importOriginal']))",
		],
	},
}

/** The message as it is reported: what to do instead, and the standard that says so. */
export const messageOf = ({ message, standards }) =>
	`${message} See agent-os/standards: ${standards.join(", ")}.`

/** Each ESLint rule in use, and how it is given its part of the project's rules. */
const ESLINT_RULES = {
	"no-restricted-syntax": (rules) =>
		rules.flatMap((rule) =>
			(rule.syntax ?? []).map((selector) => ({
				selector,
				message: messageOf(rule),
			})),
		),
	"no-restricted-imports": (rules) => {
		const entries = rules.flatMap((rule) =>
			(rule.imports ?? []).map((entry) => ({
				...entry,
				message: messageOf(rule),
			})),
		)
		return entries.length === 0
			? []
			: [
					{
						paths: entries.filter((entry) => "name" in entry),
						patterns: entries.filter((entry) => "regex" in entry),
					},
				]
	},
	"no-restricted-globals": (rules) => {
		const entries = rules.flatMap((rule) =>
			(rule.globals ?? []).map((name) => ({ name, message: messageOf(rule) })),
		)
		return entries.length === 0
			? []
			: [{ globals: entries, checkGlobalObject: true }]
	},
}

const PLUGIN = "orbitalia"

/** The rules with a name of their own, each with that name. */
const OWN_NAMES = new Map(
	Object.entries(PROJECT_RULES)
		.filter(([, rule]) => rule.ownName === true)
		.map(([name, rule]) => [rule, `${PLUGIN}/${name}`]),
)

/**
 * The rules that are reported under their own name. The baseline counts the reports of a file
 * by rule: under `no-restricted-syntax`, which a file's rules all share, a new report of one
 * rule would pass as long as the file had as many old reports of another.
 */
export const projectPlugin = {
	meta: { name: PLUGIN },
	rules: Object.fromEntries(
		[...OWN_NAMES].map(([rule, name]) => [
			name.slice(PLUGIN.length + 1),
			{
				meta: {
					type: "suggestion",
					schema: [],
					messages: { found: messageOf(rule) },
				},
				create: (context) =>
					Object.fromEntries(
						(rule.syntax ?? []).map((selector) => [
							selector,
							(node) => {
								context.report({ node, messageId: "found" })
							},
						]),
					),
			},
		]),
	),
}

/** Whether `place` is `outer` or lies in it. */
const isIn = (outer, place) =>
	outer === place || (outer.endsWith("/") && place.startsWith(outer))

const depth = (place) => place.split("/").filter(Boolean).length

/** The rules that hold for the files of this kind in a place. */
const rulesFor = (rules, place, kind) =>
	rules.filter(
		({ files, except = [], kinds = ["code"] }) =>
			kinds.includes(kind) &&
			files.some((outer) => isIn(outer, place)) &&
			!except.some((outer) => isIn(outer, place)),
	)

/**
 * The configuration blocks: one for every folder and file the rules name, from the outermost to
 * the innermost, each with all the rules that hold there. So the last block that fits a file
 * has every one of its rules, whatever a wider block said.
 */
export const projectRuleBlocks = (rules = Object.values(PROJECT_RULES)) => {
	const places = [
		...new Set(
			rules.flatMap(({ files, except = [] }) => [...files, ...except]),
		),
	].sort((a, b) => depth(a) - depth(b))

	return places.flatMap((place) => {
		const folder = place.endsWith("/")
		return (folder ? ["code", "tests"] : ["code"]).map((kind) => {
			const held = rulesFor(rules, place, kind)
			return {
				files: [
					folder
						? `${place}**/*.${kind === "tests" ? "test.ts" : "{ts,tsx}"}`
						: place,
				],
				ignores: kind === "tests" ? [] : ["**/*.test.ts"],
				plugins: { [PLUGIN]: projectPlugin },
				rules: Object.fromEntries([
					...Object.entries(ESLINT_RULES).map(([id, optionsFor]) => {
						const options = optionsFor(
							held.filter((rule) => !OWN_NAMES.has(rule)),
						)
						return [id, options.length === 0 ? "off" : ["error", ...options]]
					}),
					...[...OWN_NAMES].map(([rule, name]) => [
						name,
						held.includes(rule) ? "error" : "off",
					]),
				]),
			}
		})
	})
}
