# Campaigns on a Microsoft 365 tenant

Without preparation, Microsoft 365 quarantines the simulation or opens the links itself, and the results mean nothing. Microsoft provides a setting for this: the [advanced delivery policy](https://learn.microsoft.com/en-us/defender-office-365/advanced-delivery-policy-configure). Set it with the written agreement of the organization.

## Before you start

- Send from **outside** the tenant, from a domain reserved for simulations. The policy does not apply to messages sent within the organization.
- Use a sending server with a **fixed IPv4 address that only you use**. Do not allow the address of a shared relay: you would let the mail of its other customers through.
- Set up SPF, DKIM and DMARC for that domain and check them on the deliverability page.
- Check that your mail provider accepts authorized simulations.

## Advanced delivery

You need the Security Administrator role.

1. Open <https://security.microsoft.com/advanceddelivery>, tab **Phishing simulation**.
2. **Domain**: the domain of the sender address (the MAIL FROM or DKIM domain).
3. **Sending IP**: the public IPv4 address of your sending server.
4. **Simulation URLs to allow**: leave empty. Microsoft does not need it for links in emails.

Once it matches, Microsoft does not filter the message, does not remove it afterwards, and Safe Links does not block or open the links. Do not add the tracking host to the "Do not rewrite" list of Safe Links, and do not use a transport rule that skips spam filtering instead of this policy.

If another gateway sits in front of Microsoft 365, it needs its own exception.

## Test before the real campaign

1. Create a list with two or three informed people, including yourself.
2. Launch the campaign, then **wait 15 minutes without opening anything**. The campaign must show no click and no report. If it does, a gateway follows the links: fix that first.
3. Open the message in Outlook, click, submit the form, and check that each step appears once.
4. In Threat Explorer, the message must show the **Phishing simulation** override.

## After the campaign

Remove the domain and the address from the policy. An exception left behind is an open door.

Reports made with the Outlook button do not reach redfish: paste the addresses into **Signalements manuels** on the campaign page before you close it.
