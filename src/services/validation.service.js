const TIMEZONE = "Asia/Kolkata";

const WEEKDAYS = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
];

const pad = (value) => String(value).padStart(2, "0");


// Get current date and time in India
const getCurrentIndiaDateTime = () => {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(new Date());

    const getPart = (type) =>
        parts.find((part) => part.type === type).value;

    return {
        date: [
            getPart("year"),
            getPart("month"),
            getPart("day"),
        ].join("-"),

        minutes:
            Number(getPart("hour")) * 60 +
            Number(getPart("minute")),
    };
};


// Check whether a calendar date actually exists
const isValidDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    );
};


// Normalize customer date input
const normalizeTrialDate = (input) => {
    if (typeof input !== "string") {
        return null;
    }

    const value = input.trim().toLowerCase();

    const { date: today } = getCurrentIndiaDateTime();

    const currentDate = new Date(
        `${today}T00:00:00.000Z`
    );

    // Today
    if (value === "today") {
        return today;
    }

    // Tomorrow
    if (value === "tomorrow") {
        currentDate.setUTCDate(
            currentDate.getUTCDate() + 1
        );

        return currentDate.toISOString().slice(0, 10);
    }

    // Weekday names: Monday, Tuesday, etc.
    const targetDay = WEEKDAYS.indexOf(value);

    if (targetDay !== -1) {
        const currentDay = currentDate.getUTCDay();

        let daysToAdd =
            (targetDay - currentDay + 7) % 7;

        // If the same weekday, select next week
        if (daysToAdd === 0) {
            daysToAdd = 7;
        }

        currentDate.setUTCDate(
            currentDate.getUTCDate() + daysToAdd
        );

        return currentDate.toISOString().slice(0, 10);
    }

    // YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return value;
    }

    // DD/MM/YYYY or DD-MM-YYYY
    const dateMatch = value.match(
        /^(\d{1,2})([/-])(\d{1,2})\2(\d{4})$/
    );

    if (dateMatch) {
        const [, day, , month, year] = dateMatch;

        return `${year}-${pad(month)}-${pad(day)}`;
    }

    return null;
};


// Normalize customer time input
const normalizeTrialTime = (input) => {
    if (typeof input !== "string") {
        return null;
    }

    const value = input.trim().toUpperCase();

    const match = value.match(
        /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/
    );

    if (!match) {
        return null;
    }

    let hours = Number(match[1]);
    const minutes = Number(match[2] || "00");
    const period = match[3];

    if (minutes > 59) {
        return null;
    }

    // 12-hour format
    if (period) {
        if (hours < 1 || hours > 12) {
            return null;
        }

        hours = hours % 12;

        if (period === "PM") {
            hours += 12;
        }
    } else {
        // 24-hour format requires minutes
        if (hours > 23 || !match[2]) {
            return null;
        }
    }

    return `${pad(hours)}:${pad(minutes)}`;
};


// Validate and normalize trial date
const validateTrialDate = (input) => {
    const normalizedDate = normalizeTrialDate(input);

    if (!normalizedDate || !isValidDate(normalizedDate)) {
        return {
            valid: false,
            message:
                "Please enter a valid date.\n\n" +
                "Examples:\n" +
                "• Today\n" +
                "• Tomorrow\n" +
                "• Monday\n" +
                "• YYYY-MM-DD\n" +
                "• DD/MM/YYYY",
        };
    }

    const { date: today } = getCurrentIndiaDateTime();

    if (normalizedDate < today) {
        return {
            valid: false,
            message:
                "You cannot book a trial for a past date. " +
                "Please choose today or a future date.",
        };
    }

    return {
        valid: true,
        value: normalizedDate,
    };
};


// Validate and normalize trial time
const validateTrialTime = (input, trialDate) => {
    const normalizedTime = normalizeTrialTime(input);

    if (!normalizedTime) {
        return {
            valid: false,
            message:
                "Please enter a valid time.\n\n" +
                "Examples:\n" +
                "• 5pm\n" +
                "• 5:30 PM\n" +
                "• 17:30",
        };
    }

    if (!isValidDate(trialDate)) {
        return {
            valid: false,
            message:
                "Invalid booking date. Reply MENU to start again.",
        };
    }

    const selectedDate = new Date(
        `${trialDate}T00:00:00.000Z`
    );

    const isSunday = selectedDate.getUTCDay() === 0;

    const [hours, minutes] =
        normalizedTime.split(":").map(Number);

    const selectedMinutes = hours * 60 + minutes;

    // Gym operating hours
    const openingMinutes = isSunday ? 6 * 60 : 5 * 60;
    const closingMinutes = isSunday ? 12 * 60 : 22 * 60;

    if (
        selectedMinutes < openingMinutes ||
        selectedMinutes >= closingMinutes
    ) {
        return {
            valid: false,
            message: isSunday
                ? "On Sundays, trials must start between 6:00 AM and 11:59 AM."
                : "Monday to Saturday, trials must start between 5:00 AM and 9:59 PM.",
        };
    }

    const {
        date: currentDate,
        minutes: currentMinutes,
    } = getCurrentIndiaDateTime();

    // Date expired while customer was booking
    if (trialDate < currentDate) {
        return {
            valid: false,
            message:
                "Your selected date has passed. Reply MENU to start again.",
        };
    }

    // Reject past times
    if (
        trialDate === currentDate &&
        selectedMinutes <= currentMinutes
    ) {
        return {
            valid: false,
            message:
                "That time has already passed. " +
                "Please select a future time.",
        };
    }

    return {
        valid: true,
        value: normalizedTime,
    };
};


module.exports = {
    validateTrialDate,
    validateTrialTime,
};