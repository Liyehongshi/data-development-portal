package com.ruoyi.auth.portal;

import jakarta.servlet.http.HttpSession;
import java.net.URI;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrations;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.web.SecurityFilterChain;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(PortalOidcSettings.class)
class PortalOidcConfig
{
    @Bean
    SecurityFilterChain portalOidcSecurity(HttpSecurity http, PortalOidcSettings settings, PortalOidcLogin login)
            throws Exception
    {
        if (!settings.enabled())
        {
            return http.securityMatcher("/oauth2/authorization/portal", "/login/oauth2/code/portal")
                    .authorizeHttpRequests(authorize -> authorize.anyRequest().denyAll()).build();
        }
        validate(settings);
        ClientRegistration registration = ClientRegistrations.fromIssuerLocation(settings.issuer())
                .registrationId("portal").clientId(settings.clientId()).clientSecret(settings.clientSecret())
                .redirectUri(settings.redirectUri().toString()).scope("openid", "profile").build();
        return http.securityMatcher("/oauth2/authorization/portal", "/login/oauth2/code/portal")
                .authorizeHttpRequests(authorize -> authorize.anyRequest().permitAll())
                .oauth2Login(oidc -> oidc
                        .clientRegistrationRepository(new InMemoryClientRegistrationRepository(registration))
                        .successHandler((request, response, authentication) -> {
                            HttpSession session = request.getSession(false);
                            if (session != null)
                            {
                                session.invalidate();
                            }
                            login.complete(response, authentication);
                        })
                        .failureHandler((request, response, failure) -> login.redirect(response, "error")))
                .build();
    }

    private void validate(PortalOidcSettings settings)
    {
        URI origin = settings.portalOrigin();
        URI callback = settings.redirectUri();
        if (origin == null || callback == null || origin.getHost() == null || origin.getPath().length() > 0
                || !origin.equals(URI.create(callback.getScheme() + "://" + callback.getRawAuthority()))
                || settings.users().isEmpty() || settings.clientSecret() == null || settings.clientSecret().isBlank())
        {
            throw new IllegalArgumentException("Portal OIDC requires a portal origin, same-origin callback, client secret and subject mappings");
        }
    }
}
