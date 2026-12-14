// Free Static QR Code Generator
//
// Each type in the #qrType selector (see TYPES below) builds a plain-text
// payload that phone cameras recognize: a URL, WIFI:, vCard, MECARD:,
// mailto:, SMSTO:, tel:, geo: or iCalendar text. Everything runs in the
// browser; nothing is sent to a server.
//
// For events: builds an RFC 5545 iCalendar (.ics) VEVENT from the form, encodes it as
// the payload of a QR code, and renders that QR code as inline SVG. Phone
// camera apps that recognize VCALENDAR/VEVENT text in a scanned QR code
// (iOS Camera, most Android scanners) offer an "Add to Calendar" action
// directly &ndash; no server or file download required for that flow to work.
//
// qrcode.js (vendored, ./scripts/qrcode.js) only *registers* a UTF-8 byte
// encoder, it doesn't use it by default &ndash; its default stringToBytes just
// masks each char code to 8 bits, which mangles anything outside ASCII.
// Switch it over before any addData() call so accented text, curly quotes,
// etc. in titles/descriptions survive the round trip.
qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

(function () {
  'use strict';

  var form = document.getElementById('eventForm');
  var qrTypeSelect = document.getElementById('qrType');
  var typeTagline = document.getElementById('typeTagline');
  var formHeading = document.getElementById('form-heading');
  var formIntro = document.getElementById('formIntro');
  var resultCaption = document.getElementById('resultCaption');
  var titleInput = document.getElementById('eventTitle');
  var locationInput = document.getElementById('eventLocation');
  var mooseLodgeSelect = document.getElementById('mooseLodgeLocation');
  var lodgeListHint = document.getElementById('lodgeListHint');
  var descriptionInput = document.getElementById('eventDescription');
  var allDayCheckbox = document.getElementById('allDay');
  var mooseLodgeToggle = document.getElementById('mooseLodge');

  var startDateInput = document.getElementById('startDate');
  var startHourSelect = document.getElementById('startHour');
  var startMinuteSelect = document.getElementById('startMinute');
  var startAmPmSelect = document.getElementById('startAmPm');
  var startTimeGroup = document.getElementById('startTimeGroup');

  var endDateInput = document.getElementById('endDate');
  var endHourSelect = document.getElementById('endHour');
  var endMinuteSelect = document.getElementById('endMinute');
  var endAmPmSelect = document.getElementById('endAmPm');
  var endTimeGroup = document.getElementById('endTimeGroup');

  var eventTitleError = document.getElementById('eventTitleError');
  var startDateError = document.getElementById('startDateError');
  var endDateError = document.getElementById('endDateError');
  var formError = document.getElementById('formError');

  var resultPlaceholder = document.getElementById('resultPlaceholder');
  var resultOutput = document.getElementById('resultOutput');
  var qrContainer = document.getElementById('qrContainer');
  var qrWrapper = document.getElementById('qrWrapper');
  var downloadBtn = document.getElementById('downloadBtn');
  var generateBtn = document.getElementById('generateBtn');

  var formCard = document.querySelector('.form-card');
  var resultCard = document.querySelector('.result-card');

  var currentSvgMarkup = null;
  var currentFileSlug = 'event';

  // Event Location and the Moose Lodge toggle are remembered across visits
  // via localStorage so a returning user doesn't have to re-enter them.
  // Nothing else on the form is persisted.
  var STORAGE_KEYS = {
    location: 'eventQrCreator.eventLocation',
    mooseLodgeOn: 'eventQrCreator.mooseLodgeOn',
    mooseLodgeSelection: 'eventQrCreator.mooseLodgeSelection'
  };

  // One entry per option in the #qrType selector. Each type owns a fields
  // container (#<key>Fields) and a build() that validates its inputs and
  // returns the text to encode, or null after showing field errors. The
  // generate button, result panel and download are shared by all types.
  var TYPES = {
    event: {
      tagline: 'Turn any event into a scannable "Add to Calendar" code.',
      heading: 'Event Details',
      intro: 'Fill in your event, then generate a QR code anyone can scan to add it to their calendar.',
      caption: 'Scan with a phone camera to add this event to your calendar.',
      tooLong: 'This event’s details are too long to fit in a QR code. Try shortening the description.',
      build: buildEvent
    },
    website: {
      tagline: "Turn any website into a scannable 'browse to' code.",
      heading: 'URL Details',
      intro: 'Enter a website, store, social or payment link, then generate a QR code anyone can scan to open it.',
      caption: 'Scan with a phone camera to open this link.',
      tooLong: 'This URL is too long to fit in a QR code.',
      build: buildWebsite
    },
    wifi: {
      tagline: 'Offers to join the network.',
      heading: 'Wi–Fi Details',
      intro: 'Enter your network details, then generate a QR code guests can scan to join without typing the password.',
      caption: 'Scan with a phone camera to join this Wi–Fi network.',
      build: buildWifi
    },
    vcard: {
      tagline: 'Offers to save the contact.',
      heading: 'Contact Details',
      intro: 'Fill in the contact, then generate a QR code anyone can scan to save it to their phone.',
      caption: 'Scan with a phone camera to save this contact.',
      tooLong: 'This contact is too long to fit in a QR code. Try leaving out some fields.',
      build: buildVcard
    },
    text: {
      tagline: 'Shows the text.',
      heading: 'Text Details',
      intro: 'Type any text, then generate a QR code that shows it when scanned.',
      caption: 'Scan with a phone camera to read this text.',
      tooLong: 'This text is too long to fit in a QR code. Try shortening it.',
      build: buildText
    },
    email: {
      tagline: 'Opens a new email, already filled in.',
      heading: 'Email Details',
      intro: 'Fill in the email, then generate a QR code that opens it ready to send.',
      caption: 'Scan with a phone camera to start this email.',
      tooLong: 'This email is too long to fit in a QR code. Try shortening the message.',
      build: buildEmail
    },
    sms: {
      tagline: 'Opens a new text, already filled in.',
      heading: 'Text Message Details',
      intro: 'Fill in the number and message, then generate a QR code that opens the text ready to send.',
      caption: 'Scan with a phone camera to start this text message.',
      tooLong: 'This message is too long to fit in a QR code. Try shortening it.',
      build: buildSms
    },
    phone: {
      tagline: 'Opens the dialer.',
      heading: 'Phone Details',
      intro: 'Enter a phone number, then generate a QR code that opens the dialer ready to call.',
      caption: 'Scan with a phone camera to call this number.',
      build: buildPhone
    },
    geo: {
      tagline: 'Opens the maps app.',
      heading: 'Location Details',
      intro: 'Enter the coordinates of a place, then generate a QR code that opens it in a maps app.',
      caption: 'Scan with a phone camera to open this location in a maps app.',
      build: buildGeo
    },
    mecard: {
      tagline: 'Offers to save the contact. Same as vCard, but shorter so the code is smaller.',
      heading: 'Contact Details',
      intro: 'Fill in the contact, then generate a compact QR code anyone can scan to save it to their phone.',
      caption: 'Scan with a phone camera to save this contact.',
      tooLong: 'This contact is too long to fit in a QR code. Try leaving out some fields.',
      build: buildMecard
    }
  };

  var wifiSecuritySelect = document.getElementById('wifiSecurity');
  var wifiPasswordGroup = document.getElementById('wifiPasswordGroup');

  populateMinutes(startMinuteSelect);
  populateMinutes(endMinuteSelect);
  restoreSavedLocation();
  qrTypeSelect.addEventListener('change', function () {
    setQrTypeMode(currentType());
  });

  // "Contact card" in the selector is one option backed by two TYPES
  // entries (vcard / mecard); these radios pick which one is live.
  var contactFormatGroup = document.getElementById('contactFormatGroup');
  var contactFormatRadios = document.querySelectorAll('input[name="contactFormat"]');
  for (var r = 0; r < contactFormatRadios.length; r++) {
    contactFormatRadios[r].addEventListener('change', function () {
      var to = contactFormat();
      copyContactFields(to === 'vcard' ? 'mecard' : 'vcard', to);
      setQrTypeMode(to);
    });
  }

  setQrTypeMode(currentType());

  function contactFormat() {
    var checked = document.querySelector('input[name="contactFormat"]:checked');
    return checked && checked.value === 'mecard' ? 'mecard' : 'vcard';
  }

  // Carries the fields both formats share across a format switch so the
  // user doesn't have to retype them. Only fills fields that are empty.
  function copyContactFields(from, to) {
    ['First', 'Last', 'Phone', 'Email', 'Url'].forEach(function (name) {
      var src = document.getElementById(from + name);
      var dest = document.getElementById(to + name);
      if (src.value && !dest.value) dest.value = src.value;
    });
  }

  wifiSecuritySelect.addEventListener('change', updateWifiPasswordVisibility);
  updateWifiPasswordVisibility();

  // WCAG 1.4.13: Esc hides any open help tooltip without moving focus or
  // the pointer. It can reopen once the pointer leaves or focus moves on.
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var rows = document.querySelectorAll('.label-row');
    for (var i = 0; i < rows.length; i++) rows[i].classList.add('tooltip-dismissed');
  });
  var labelRows = document.querySelectorAll('.label-row');
  for (var lr = 0; lr < labelRows.length; lr++) {
    (function (row) {
      var reset = function () { row.classList.remove('tooltip-dismissed'); };
      row.addEventListener('mouseleave', reset);
      row.addEventListener('focusout', reset);
    })(labelRows[lr]);
  }

  function updateWifiPasswordVisibility() {
    wifiPasswordGroup.hidden = wifiSecuritySelect.value === 'nopass';
  }

  function currentType() {
    var value = qrTypeSelect.value;
    if (value === 'contact') return contactFormat();
    return TYPES[value] ? value : 'event';
  }

  // Shows only the selected type's fields and swaps the headings and
  // captions to match.
  function setQrTypeMode(type) {
    var key = TYPES[type] ? type : 'event';
    Object.keys(TYPES).forEach(function (k) {
      document.getElementById(k + 'Fields').hidden = k !== key;
    });
    contactFormatGroup.hidden = key !== 'vcard' && key !== 'mecard';

    var copy = TYPES[key];
    typeTagline.textContent = copy.tagline;
    formHeading.textContent = copy.heading;
    formIntro.textContent = copy.intro;
    resultCaption.textContent = copy.caption;

    clearAllErrors();
  }

  function clearAllErrors() {
    formError.textContent = '';
    var errors = form.querySelectorAll('.field-error');
    for (var i = 0; i < errors.length; i++) errors[i].textContent = '';
    var invalid = form.querySelectorAll('[aria-invalid]');
    for (var j = 0; j < invalid.length; j++) invalid[j].removeAttribute('aria-invalid');
  }

  allDayCheckbox.addEventListener('change', function () {
    startTimeGroup.hidden = allDayCheckbox.checked;
    endTimeGroup.hidden = allDayCheckbox.checked;
  });

  locationInput.addEventListener('input', function () {
    writeStoredValue(STORAGE_KEYS.location, locationInput.value);
  });

  mooseLodgeSelect.addEventListener('change', function () {
    writeStoredValue(STORAGE_KEYS.mooseLodgeSelection, mooseLodgeSelect.value);
  });

  mooseLodgeToggle.addEventListener('click', function () {
    var isOn = mooseLodgeToggle.getAttribute('aria-checked') === 'true';
    var turningOn = !isOn;
    setMooseLodgeMode(turningOn);
    writeStoredValue(STORAGE_KEYS.mooseLodgeOn, String(turningOn));
    if (turningOn) {
      mooseLodgeSelect.focus();
    } else {
      locationInput.focus();
    }
  });

  // Swaps Event Location between the free-text input and the LA County
  // lodge dropdown &ndash; only one is ever the "live" control read on submit.
  // Shared by the toggle's click handler and the on-load restore below so
  // both stay in sync with a single source of truth for the visual state.
  function setMooseLodgeMode(turningOn) {
    mooseLodgeToggle.setAttribute('aria-checked', String(turningOn));
    locationInput.hidden = turningOn;
    mooseLodgeSelect.hidden = !turningOn;
    lodgeListHint.hidden = !turningOn;
  }

  function restoreSavedLocation() {
    var savedLocation = readStoredValue(STORAGE_KEYS.location);
    if (savedLocation !== null) {
      locationInput.value = savedLocation;
    }

    var savedSelection = readStoredValue(STORAGE_KEYS.mooseLodgeSelection);
    if (savedSelection !== null && selectHasOption(mooseLodgeSelect, savedSelection)) {
      mooseLodgeSelect.value = savedSelection;
    }

    setMooseLodgeMode(readStoredValue(STORAGE_KEYS.mooseLodgeOn) === 'true');
  }

  function selectHasOption(selectEl, value) {
    for (var i = 0; i < selectEl.options.length; i++) {
      if (selectEl.options[i].value === value) return true;
    }
    return false;
  }

  function readStoredValue(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function writeStoredValue(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (err) {
      // Private browsing / disabled storage &ndash; persistence just won't work.
    }
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    flashElement(generateBtn, 'flash-press');
    handleSubmit();
  });

  downloadBtn.addEventListener('click', downloadQrAsPng);

  function populateMinutes(select) {
    for (var m = 0; m < 60; m++) {
      var value = pad2(m);
      var opt = document.createElement('option');
      opt.value = value;
      opt.textContent = value;
      select.appendChild(opt);
    }
    select.value = '00';
  }

  function handleSubmit() {
    var type = TYPES[currentType()];
    clearAllErrors();

    var result = type.build();
    if (!result) return;

    try {
      renderQrCode(result.payload, result.alt, result.title);
      currentFileSlug = slugify(result.slug);
    } catch (err) {
      formError.textContent = type.tooLong || 'This is too long to fit in a QR code.';
    }
  }

  // ---------------------------------------------------------------
  // Payload builders, one per type. Each returns
  // { payload, alt, title, slug } or null after showing errors.
  // ---------------------------------------------------------------

  function val(id) {
    return document.getElementById(id).value.trim();
  }

  function fieldError(inputId, errorId, message) {
    showFieldError(document.getElementById(inputId), document.getElementById(errorId), message);
  }

  // A bare "example.com" is a common thing to type but isn't a valid
  // absolute URL (and most scanners won't treat it as a link) without a
  // scheme, so assume https:// when the user left one off.
  function normalizeUrl(raw) {
    var url = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw;
    try {
      new URL(url);
      return url;
    } catch (err) {
      return null;
    }
  }

  function isValidEmail(str) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str);
  }

  // Keeps digits and a leading +, dropping spaces, dashes and brackets.
  function cleanPhone(raw) {
    var digits = raw.replace(/[^\d]/g, '');
    return (/^\s*\+/.test(raw) ? '+' : '') + digits;
  }

  function urlResult(inputId, errorId, label) {
    var raw = val(inputId);
    if (!raw) {
      fieldError(inputId, errorId, 'A ' + label + ' is required.');
      return null;
    }
    var url = normalizeUrl(raw);
    if (!url) {
      fieldError(inputId, errorId, 'Enter a valid ' + label + '.');
      return null;
    }
    return {
      payload: url,
      alt: 'QR code that opens ' + url + ' when scanned',
      title: 'Open: ' + url,
      slug: url.replace(/^https?:\/\//i, '')
    };
  }

  function buildWebsite() {
    return urlResult('websiteUrl', 'websiteUrlError', 'web address');
  }

  // Wi-Fi network config format (originally from ZXing, now read natively by
  // iOS and Android cameras): WIFI:T:<auth>;S:<ssid>;P:<password>;H:true;;
  // Special characters \ ; , : " in values are backslash-escaped.
  function escapeWifi(str) {
    return String(str).replace(/([\\;,:"])/g, '\\$1');
  }

  function buildWifi() {
    var ssid = document.getElementById('wifiSsid').value;
    var security = wifiSecuritySelect.value;
    var password = document.getElementById('wifiPassword').value;
    var hiddenNet = document.getElementById('wifiHidden').checked;
    var ok = true;

    if (!ssid.trim()) {
      fieldError('wifiSsid', 'wifiSsidError', 'The network name is required.');
      ok = false;
    }
    if (security !== 'nopass' && !password) {
      fieldError('wifiPassword', 'wifiPasswordError', 'The password is required for a secured network.');
      ok = false;
    }
    if (!ok) return null;

    var payload = 'WIFI:T:' + security + ';S:' + escapeWifi(ssid) + ';';
    if (security !== 'nopass') payload += 'P:' + escapeWifi(password) + ';';
    if (hiddenNet) payload += 'H:true;';
    payload += ';';

    return {
      payload: payload,
      alt: 'QR code that joins the Wi–Fi network ' + ssid + ' when scanned',
      title: 'Join Wi–Fi: ' + ssid,
      slug: 'wifi-' + ssid
    };
  }

  // vCard 3.0 (RFC 2426). Text values use the same escaping and line
  // folding rules as iCalendar, so the ICS helpers are reused.
  function buildVcard() {
    var first = val('vcardFirst');
    var last = val('vcardLast');
    var org = val('vcardOrg');
    var email = val('vcardEmail');
    var ok = true;

    if (!first && !last && !org) {
      fieldError('vcardFirst', 'vcardNameError', 'Enter a name or a company.');
      ok = false;
    }
    if (email && !isValidEmail(email)) {
      fieldError('vcardEmail', 'vcardEmailError', 'Enter a valid email address.');
      ok = false;
    }
    if (!ok) return null;

    var fullName = [first, last].filter(Boolean).join(' ') || org;
    var e = escapeIcsText;
    var lines = ['BEGIN:VCARD', 'VERSION:3.0'];
    lines.push('N:' + e(last) + ';' + e(first) + ';;;');
    lines.push('FN:' + e(fullName));
    if (org) lines.push('ORG:' + e(org));
    if (val('vcardTitle')) lines.push('TITLE:' + e(val('vcardTitle')));
    if (val('vcardPhone')) lines.push('TEL;TYPE=CELL:' + cleanPhone(val('vcardPhone')));
    if (email) lines.push('EMAIL:' + e(email));
    var site = val('vcardUrl') && normalizeUrl(val('vcardUrl'));
    if (site) lines.push('URL:' + site);

    var adr = [val('vcardStreet'), val('vcardCity'), val('vcardState'), val('vcardZip'), val('vcardCountry')];
    if (adr.some(Boolean)) {
      lines.push('ADR;TYPE=WORK:;;' + adr.map(e).join(';'));
    }
    lines.push('END:VCARD');

    return {
      payload: lines.map(foldIcsLine).join('\r\n') + '\r\n',
      alt: 'QR code that saves the contact ' + fullName + ' when scanned',
      title: 'Save contact: ' + fullName,
      slug: fullName
    };
  }

  // MeCard (NTT Docomo): MECARD:N:Last,First;TEL:...;EMAIL:...;;
  // Special characters \ ; , : in values are backslash-escaped.
  function escapeMecard(str) {
    return String(str).replace(/([\\;,:])/g, '\\$1');
  }

  function buildMecard() {
    var first = val('mecardFirst');
    var last = val('mecardLast');
    var email = val('mecardEmail');
    var ok = true;

    if (!first && !last) {
      fieldError('mecardFirst', 'mecardNameError', 'Enter a name.');
      ok = false;
    }
    if (email && !isValidEmail(email)) {
      fieldError('mecardEmail', 'mecardEmailError', 'Enter a valid email address.');
      ok = false;
    }
    if (!ok) return null;

    var name = last && first ? escapeMecard(last) + ',' + escapeMecard(first) : escapeMecard(last || first);
    var payload = 'MECARD:N:' + name + ';';
    if (val('mecardPhone')) payload += 'TEL:' + cleanPhone(val('mecardPhone')) + ';';
    if (email) payload += 'EMAIL:' + escapeMecard(email) + ';';
    var site = val('mecardUrl') && normalizeUrl(val('mecardUrl'));
    if (site) payload += 'URL:' + escapeMecard(site) + ';';
    if (val('mecardAddress')) payload += 'ADR:' + escapeMecard(val('mecardAddress')) + ';';
    payload += ';';

    var fullName = [first, last].filter(Boolean).join(' ');
    return {
      payload: payload,
      alt: 'QR code that saves the contact ' + fullName + ' when scanned',
      title: 'Save contact: ' + fullName,
      slug: fullName
    };
  }

  function buildText() {
    var text = document.getElementById('plainText').value;
    if (!text.trim()) {
      fieldError('plainText', 'plainTextError', 'Enter some text.');
      return null;
    }
    return {
      payload: text,
      alt: 'QR code containing text',
      title: 'Text: ' + text.slice(0, 60),
      slug: 'text-' + text.slice(0, 30)
    };
  }

  function buildEmail() {
    var to = val('emailTo');
    if (!to) {
      fieldError('emailTo', 'emailToError', 'An email address is required.');
      return null;
    }
    if (!isValidEmail(to)) {
      fieldError('emailTo', 'emailToError', 'Enter a valid email address.');
      return null;
    }

    var params = [];
    var subject = val('emailSubject');
    var body = document.getElementById('emailBody').value.trim();
    if (subject) params.push('subject=' + encodeURIComponent(subject));
    if (body) params.push('body=' + encodeURIComponent(body));

    return {
      payload: 'mailto:' + to + (params.length ? '?' + params.join('&') : ''),
      alt: 'QR code that starts an email to ' + to + ' when scanned',
      title: 'Email: ' + to,
      slug: 'email-' + to
    };
  }

  function phoneResult(inputId, errorId) {
    var number = cleanPhone(val(inputId));
    if (number.replace('+', '').length < 3) {
      fieldError(inputId, errorId, 'Enter a valid phone number.');
      return null;
    }
    return number;
  }

  function buildSms() {
    var number = phoneResult('smsNumber', 'smsNumberError');
    if (!number) return null;
    var message = document.getElementById('smsMessage').value.trim();
    return {
      payload: 'SMSTO:' + number + ':' + message,
      alt: 'QR code that starts a text message to ' + number + ' when scanned',
      title: 'Text message: ' + number,
      slug: 'sms-' + number
    };
  }

  function buildPhone() {
    var number = phoneResult('phoneNumber', 'phoneNumberError');
    if (!number) return null;
    return {
      payload: 'tel:' + number,
      alt: 'QR code that calls ' + number + ' when scanned',
      title: 'Call: ' + number,
      slug: 'call-' + number
    };
  }

  function buildGeo() {
    var match = val('geoCoords').match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
    var lat = match && parseFloat(match[1]);
    var lng = match && parseFloat(match[2]);
    if (!match || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      fieldError('geoCoords', 'geoCoordsError', 'Enter latitude and longitude, like 40.7128, -74.0060.');
      return null;
    }
    return {
      payload: 'geo:' + lat + ',' + lng,
      alt: 'QR code that opens the location ' + lat + ', ' + lng + ' in a maps app when scanned',
      title: 'Map location: ' + lat + ', ' + lng,
      slug: 'location-' + lat + '-' + lng
    };
  }

  function buildEvent() {
    var title = titleInput.value.trim();
    var isMooseLodgeEvent = mooseLodgeToggle.getAttribute('aria-checked') === 'true';
    var location = (isMooseLodgeEvent ? mooseLodgeSelect.value : locationInput.value).trim();
    var description = descriptionInput.value.trim();
    var allDay = allDayCheckbox.checked;
    var startDate = startDateInput.value;
    var endDate = endDateInput.value;

    var hasError = false;

    if (!title) {
      showFieldError(titleInput, eventTitleError, 'Event title is required.');
      hasError = true;
    }
    if (!startDate) {
      showFieldError(startDateInput, startDateError, 'Event start date is required.');
      hasError = true;
    }

    var dtStart, dtEnd, dtStartDate, dtEndDate;

    if (!hasError) {
      if (allDay) {
        dtStartDate = formatDateOnly(startDate);
        if (endDate && endDate < startDate) {
          showFieldError(endDateInput, endDateError, 'End date must be on or after the start date.');
          hasError = true;
        } else {
          var lastDay = endDate || startDate;
          dtEndDate = formatDateOnly(addDays(lastDay, 1));
        }
      } else {
        var startHour24 = to24Hour(parseInt(startHourSelect.value, 10), startAmPmSelect.value);
        var startMinute = parseInt(startMinuteSelect.value, 10);
        dtStart = formatFloatingDateTime(startDate, startHour24, startMinute);

        if (endDate) {
          var endHour24 = to24Hour(parseInt(endHourSelect.value, 10), endAmPmSelect.value);
          var endMinute = parseInt(endMinuteSelect.value, 10);
          dtEnd = formatFloatingDateTime(endDate, endHour24, endMinute);

          if (dtEnd <= dtStart) {
            showFieldError(endDateInput, endDateError, 'End date and time must be after the start date and time.');
            hasError = true;
          }
        } else {
          var plusOne = addOneHour(startDate, startHour24, startMinute);
          dtEnd = formatFloatingDateTime(plusOne.dateStr, plusOne.hour, plusOne.minute);
        }
      }
    }

    if (hasError) {
      return null;
    }

    var evt = {
      uid: makeUid(),
      dtstamp: formatUtcStamp(new Date()),
      allDay: allDay,
      dtStart: dtStart,
      dtEnd: dtEnd,
      dtStartDate: dtStartDate,
      dtEndDate: dtEndDate,
      title: title,
      location: location,
      description: description,
      isMooseLodgeEvent: isMooseLodgeEvent
    };

    return {
      payload: buildIcs(evt),
      alt: 'QR code that adds "' + title + '" to your calendar when scanned',
      title: 'Add to calendar: ' + title,
      slug: title
    };
  }

  function renderQrCode(payload, altText, titleText) {
    var qr = qrcode(0, 'M');
    qr.addData(payload);
    qr.make();

    var svg = qr.createSvgTag({
      cellSize: 6,
      margin: 4,
      alt: altText,
      title: titleText
    });

    qrContainer.innerHTML = svg;
    currentSvgMarkup = svg;

    resultPlaceholder.hidden = true;
    resultOutput.hidden = false;
    flashElement(qrWrapper, 'flash-new');
    flashElement(qrContainer, 'reveal-in');

    // requestAnimationFrame so the layout has reflowed after the hidden
    // toggle above before we measure it &ndash; otherwise resultCard's rect can
    // still reflect its old (placeholder) height.
    window.requestAnimationFrame(scrollToResultIfBelowForm);
  }

  // On narrow viewports the two-column .layout grid (styles.css) stacks to
  // one column, pushing the result card below the form instead of beside
  // it. Detect that purely from geometry &ndash; the result card's top sitting
  // at/after the form card's bottom edge &ndash; rather than duplicating the
  // CSS breakpoint here, then scroll the newly-generated QR code into view.
  function scrollToResultIfBelowForm() {
    var formRect = formCard.getBoundingClientRect();
    var resultRect = resultCard.getBoundingClientRect();
    var isStackedBelowForm = resultRect.top >= formRect.bottom - 1;

    if (isStackedBelowForm) {
      resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function downloadQrAsPng() {
    if (!currentSvgMarkup) return;

    var svgBlob = new Blob([currentSvgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(svgBlob);
    var img = new Image();

    img.onload = function () {
      var canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);

      canvas.toBlob(function (blob) {
        var pngUrl = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = pngUrl;
        a.download = currentFileSlug + '-qr-code.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(pngUrl); }, 1000);
      }, 'image/png');
    };

    img.src = url;
  }

  // ---------------------------------------------------------------
  // iCalendar (.ics) construction
  // ---------------------------------------------------------------

  function buildIcs(evt) {
    var lines = [];
    lines.push('BEGIN:VCALENDAR');
    lines.push('VERSION:2.0');
    lines.push('PRODID:-//Event QR Code Creator//EN');
    lines.push('CALSCALE:GREGORIAN');
    lines.push('METHOD:PUBLISH');
    lines.push('BEGIN:VEVENT');
    lines.push('UID:' + evt.uid);
    lines.push('DTSTAMP:' + evt.dtstamp);

    if (evt.allDay) {
      lines.push('DTSTART;VALUE=DATE:' + evt.dtStartDate);
      lines.push('DTEND;VALUE=DATE:' + evt.dtEndDate);
    } else {
      lines.push('DTSTART:' + evt.dtStart);
      lines.push('DTEND:' + evt.dtEnd);
    }

    lines.push('SUMMARY:' + escapeIcsText(evt.title));
    if (evt.location) lines.push('LOCATION:' + escapeIcsText(evt.location));
    if (evt.description) lines.push('DESCRIPTION:' + escapeIcsText(evt.description));
    if (evt.isMooseLodgeEvent) lines.push('CATEGORIES:MOOSE LODGE');

    lines.push('END:VEVENT');
    lines.push('END:VCALENDAR');

    return lines.map(foldIcsLine).join('\r\n') + '\r\n';
  }

  // RFC 5545 3.3.11: backslash, semicolon, and comma are escaped with a
  // leading backslash; newlines become the two-character sequence \n.
  function escapeIcsText(str) {
    return String(str)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r\n|\r|\n/g, '\\n');
  }

  // RFC 5545 3.1: content lines longer than 75 octets must be folded with
  // CRLF + a single leading space. Split on byte boundaries (not char
  // boundaries) so folding never lands mid-UTF-8-sequence.
  function foldIcsLine(line) {
    var bytes = Array.from(new TextEncoder().encode(line));
    if (bytes.length <= 75) return line;

    var decoder = new TextDecoder();
    var segments = [];
    var i = 0;
    var limit = 75;

    while (i < bytes.length) {
      var end = Math.min(i + limit, bytes.length);
      while (end < bytes.length && (bytes[end] & 0xC0) === 0x80) end--;
      segments.push(decoder.decode(new Uint8Array(bytes.slice(i, end))));
      i = end;
      limit = 74; // continuation lines carry a leading space that counts toward the 75-octet cap
    }

    return segments.join('\r\n ');
  }

  function makeUid() {
    var id = (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2);
    return id + '@event-qr-creator.local';
  }

  function formatUtcStamp(date) {
    return date.getUTCFullYear() + pad2(date.getUTCMonth() + 1) + pad2(date.getUTCDate()) +
      'T' + pad2(date.getUTCHours()) + pad2(date.getUTCMinutes()) + pad2(date.getUTCSeconds()) + 'Z';
  }

  // ---------------------------------------------------------------
  // Date/time helpers
  //
  // DTSTART/DTEND are emitted as "floating" local time (no Z, no TZID)
  // since the form has no timezone field &ndash; calendar apps interpret these
  // in the viewer's own local timezone, which matches what the organizer
  // typed without requiring them to think about UTC offsets.
  // ---------------------------------------------------------------

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function to24Hour(hour12, ampm) {
    var h = hour12 % 12;
    if (ampm === 'PM') h += 12;
    return h;
  }

  function formatFloatingDateTime(dateStr, hour, minute) {
    var parts = dateStr.split('-');
    return parts[0] + parts[1] + parts[2] + 'T' + pad2(hour) + pad2(minute) + '00';
  }

  function formatDateOnly(dateStr) {
    var parts = dateStr.split('-');
    return parts[0] + parts[1] + parts[2];
  }

  function addDays(dateStr, days) {
    var parts = dateStr.split('-').map(Number);
    var dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate());
  }

  function addOneHour(dateStr, hour24, minute) {
    var parts = dateStr.split('-').map(Number);
    var dt = new Date(parts[0], parts[1] - 1, parts[2], hour24, minute, 0);
    dt.setHours(dt.getHours() + 1);
    return {
      dateStr: dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()),
      hour: dt.getHours(),
      minute: dt.getMinutes()
    };
  }

  function slugify(str) {
    return str.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'my';
  }

  // Re-triggers a CSS animation class even if it's already present (e.g. the
  // user clicks Generate again before the previous flash finished) &ndash; the
  // reflow forced by reading offsetWidth is what makes the restart work.
  function flashElement(el, className) {
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
  }

  // ---------------------------------------------------------------
  // Validation UI
  // ---------------------------------------------------------------

  function showFieldError(input, errorEl, message) {
    errorEl.textContent = message;
    input.setAttribute('aria-invalid', 'true');
  }
})();
