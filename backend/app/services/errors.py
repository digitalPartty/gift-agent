class NotFoundError(Exception):
    pass


class ConflictError(Exception):
    pass


class InvalidInputError(Exception):
    pass


class ForbiddenError(Exception):
    pass


class ConfigurationError(Exception):
    """The current user has no usable model/search configuration."""
